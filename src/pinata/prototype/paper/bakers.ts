// PROTOTYPE — every slow model builder, in one place the dev server can load in Node (see paper/bake.ts).
// Must stay free of browser-only APIs. Pages don't import it (useBaked names its model): it pulls in every builder,
// and a page only needs one when its model isn't baked.
import { buildAguila } from '../aguila/aguila'
import { buildAjolote } from '../ajolote/ajolote'
import { buildArdilla } from '../ardilla/ardilla'
import { buildArmadillo } from '../armadillo/armadillo'
import { buildAvestruz } from '../avestruz/avestruz'
import { buildBurro } from '../burro/burro'
import { buildCamello } from '../camello/camello'
import { buildCabra } from '../cabra/cabra'
import { buildBisonte } from '../bisonte/bisonte'
import { buildAlacran } from '../alacran/alacran'
import { buildCangrejo } from '../cangrejo/cangrejo'
import { buildCanguro } from '../canguro/canguro'
import { buildCaballo } from '../caballo/caballo'
import { buildCarnero } from '../carnero/carnero'
import { buildCascabel } from '../cascabel/cascabel'
import { buildCerdo } from '../cerdo/cerdo'
import { buildCiclope } from '../ciclope/ciclope'
import { buildBird } from '../colibri/bird'
import { buildCocodrilo } from '../cocodrilo/cocodrilo'
import { buildConejo } from '../conejo/conejo'
import { buildElefante } from '../elefante/elefante'
import { buildGallina } from '../gallina/gallina'
import { buildGallo } from '../gallo/gallo'
import { buildGarza } from '../garza/garza'
import { buildFlamenco } from '../flamenco/flamenco'
import { buildGorila } from '../gorila/gorila'
import { buildHipopotamo } from '../hipopotamo/hipopotamo'
import { buildGente } from '../gente/gente'
import { buildHumano } from '../humano/humano'
import { buildIguana } from '../iguana/iguana'
import { buildKomodo } from '../komodo/komodo'
import { buildJabali } from '../jabali/jabali'
import { buildTucan } from '../tucan/tucan'
import { buildJaguar } from '../jaguar/jaguar'
import { buildJirafa } from '../jirafa/jirafa'
import { buildKoi } from '../koi/koi'
import { buildLeon } from '../leon/leon'
import { buildLobo } from '../lobo/lobo'
import { buildMariachi } from '../mariachi/mariachi'
import { buildManta } from '../manta/manta'
import { buildMapache } from '../mapache/mapache'
import { buildMedusa } from '../medusa/medusa'
import { buildMonarca } from '../monarca/monarca'
import { buildMono } from '../mono/mono'
import { buildMurcielago } from '../murcielago/murcielago'
import { buildOso } from '../oso/oso'
import { buildPato } from '../pato/pato'
import { buildPavorreal } from '../pavorreal/pavorreal'
import { buildPinguino } from '../pinguino/pinguino'
import { buildRana } from '../rana/rana'
import { buildRinoceronte } from '../rinoceronte/rinoceronte'
import { buildLlama } from '../llama/llama'
import { buildTecolote } from '../tecolote/tecolote'
import { buildTiburon } from '../tiburon/tiburon'
import { buildTortuga } from '../tortuga/tortuga'
import { buildToro } from '../toro/toro'
import { buildVaca } from '../vaca/vaca'
import { buildVenado } from '../venado/venado'
import { buildXexook } from '../xexook/xexook'
import { buildXolo } from '../xolo/xolo'
import { buildFox, type Fox } from '../pretztail/fox'
import { packFox } from '../pretztail/foxBake'
import { buildVestidor } from '../vestidor/build'
import { buildZopilote } from '../zopilote/zopilote'
import { buildLoro } from '../loro/loro'
import { buildPaloma } from '../paloma/paloma'
import { buildCardenal } from '../cardenal/cardenal'
import { buildPulpo } from '../pulpo/pulpo'
import { buildZorro } from '../zorro/zorro'
import { buildCisne } from '../cisne/cisne'
import { buildAlce } from '../alce/alce'
import { buildArana } from '../arana/arana'
import { buildLibelula } from '../libelula/libelula'
import { buildFoca } from '../foca/foca'
import { buildTapir } from '../tapir/tapir'
import { buildMorsa } from '../morsa/morsa'
import { buildDelfin } from '../delfin/delfin'
import { buildRataPinata } from '../rata/rata'
import { buildTlacuache } from '../tlacuache/tlacuache'
import { buildPerezoso } from '../perezoso/perezoso'
import { buildHormiguero } from '../hormiguero/hormiguero'
import { buildCobra } from '../cobra/cobra'
import { buildLinterna } from '../linterna/linterna'
import { buildOrnitorrinco } from '../ornitorrinco/ornitorrinco'
import { buildEquidna } from '../equidna/equidna'
import { buildCaracol } from '../caracol/caracol'
import { buildBobo } from '../bobo/bobo'
import { buildAbeja } from '../abeja/abeja'
import { buildQuetzal } from '../quetzal/quetzal'
import type { Baker } from './bake'

export const bakers = {
  colibri: { build: buildBird } satisfies Baker<Parameters<typeof buildBird>, ReturnType<typeof buildBird>>,
  burro: { build: buildBurro } satisfies Baker<Parameters<typeof buildBurro>, ReturnType<typeof buildBurro>>,
  caballo: { build: buildCaballo } satisfies Baker<Parameters<typeof buildCaballo>, ReturnType<typeof buildCaballo>>,
  aguila: { build: buildAguila } satisfies Baker<Parameters<typeof buildAguila>, ReturnType<typeof buildAguila>>,
  ajolote: { build: buildAjolote } satisfies Baker<Parameters<typeof buildAjolote>, ReturnType<typeof buildAjolote>>,
  jaguar: { build: buildJaguar } satisfies Baker<Parameters<typeof buildJaguar>, ReturnType<typeof buildJaguar>>,
  monarca: { build: buildMonarca } satisfies Baker<Parameters<typeof buildMonarca>, ReturnType<typeof buildMonarca>>,
  llama: { build: buildLlama } satisfies Baker<Parameters<typeof buildLlama>, ReturnType<typeof buildLlama>>,
  carnero: { build: buildCarnero } satisfies Baker<Parameters<typeof buildCarnero>, ReturnType<typeof buildCarnero>>,
  cerdo: { build: buildCerdo } satisfies Baker<Parameters<typeof buildCerdo>, ReturnType<typeof buildCerdo>>,
  conejo: { build: buildConejo } satisfies Baker<Parameters<typeof buildConejo>, ReturnType<typeof buildConejo>>,
  gallo: { build: buildGallo } satisfies Baker<Parameters<typeof buildGallo>, ReturnType<typeof buildGallo>>,
  gallina: { build: buildGallina } satisfies Baker<Parameters<typeof buildGallina>, ReturnType<typeof buildGallina>>,
  humano: { build: buildHumano } satisfies Baker<Parameters<typeof buildHumano>, ReturnType<typeof buildHumano>>,
  gente: { build: buildGente } satisfies Baker<Parameters<typeof buildGente>, ReturnType<typeof buildGente>>,
  mariachi: { build: buildMariachi } satisfies Baker<Parameters<typeof buildMariachi>, ReturnType<typeof buildMariachi>>,
  tortuga: { build: buildTortuga } satisfies Baker<Parameters<typeof buildTortuga>, ReturnType<typeof buildTortuga>>,
  vaca: { build: buildVaca } satisfies Baker<Parameters<typeof buildVaca>, ReturnType<typeof buildVaca>>,
  toro: { build: buildToro } satisfies Baker<Parameters<typeof buildToro>, ReturnType<typeof buildToro>>,
  cocodrilo: { build: buildCocodrilo } satisfies Baker<Parameters<typeof buildCocodrilo>, ReturnType<typeof buildCocodrilo>>,
  tecolote: { build: buildTecolote } satisfies Baker<Parameters<typeof buildTecolote>, ReturnType<typeof buildTecolote>>,
  ciclope: { build: buildCiclope } satisfies Baker<Parameters<typeof buildCiclope>, ReturnType<typeof buildCiclope>>,
  murcielago: { build: buildMurcielago } satisfies Baker<Parameters<typeof buildMurcielago>, ReturnType<typeof buildMurcielago>>,
  tiburon: { build: buildTiburon } satisfies Baker<Parameters<typeof buildTiburon>, ReturnType<typeof buildTiburon>>,
  xexook: { build: buildXexook } satisfies Baker<Parameters<typeof buildXexook>, ReturnType<typeof buildXexook>>,
  oso: { build: buildOso } satisfies Baker<Parameters<typeof buildOso>, ReturnType<typeof buildOso>>,
  venado: { build: buildVenado } satisfies Baker<Parameters<typeof buildVenado>, ReturnType<typeof buildVenado>>,
  koi: { build: buildKoi } satisfies Baker<Parameters<typeof buildKoi>, ReturnType<typeof buildKoi>>,
  manta: { build: buildManta } satisfies Baker<Parameters<typeof buildManta>, ReturnType<typeof buildManta>>,
  medusa: { build: buildMedusa } satisfies Baker<Parameters<typeof buildMedusa>, ReturnType<typeof buildMedusa>>,
  gorila: { build: buildGorila } satisfies Baker<Parameters<typeof buildGorila>, ReturnType<typeof buildGorila>>,
  pato: { build: buildPato } satisfies Baker<Parameters<typeof buildPato>, ReturnType<typeof buildPato>>,
  garza: { build: buildGarza } satisfies Baker<Parameters<typeof buildGarza>, ReturnType<typeof buildGarza>>,
  flamenco: { build: buildFlamenco } satisfies Baker<Parameters<typeof buildFlamenco>, ReturnType<typeof buildFlamenco>>,
  pavorreal: { build: buildPavorreal } satisfies Baker<Parameters<typeof buildPavorreal>, ReturnType<typeof buildPavorreal>>,
  rana: { build: buildRana } satisfies Baker<Parameters<typeof buildRana>, ReturnType<typeof buildRana>>,
  cascabel: { build: buildCascabel } satisfies Baker<Parameters<typeof buildCascabel>, ReturnType<typeof buildCascabel>>,
  elefante: { build: buildElefante } satisfies Baker<Parameters<typeof buildElefante>, ReturnType<typeof buildElefante>>,
  jirafa: { build: buildJirafa } satisfies Baker<Parameters<typeof buildJirafa>, ReturnType<typeof buildJirafa>>,
  avestruz: { build: buildAvestruz } satisfies Baker<Parameters<typeof buildAvestruz>, ReturnType<typeof buildAvestruz>>,
  xolo: { build: buildXolo } satisfies Baker<Parameters<typeof buildXolo>, ReturnType<typeof buildXolo>>,
  canguro: { build: buildCanguro } satisfies Baker<Parameters<typeof buildCanguro>, ReturnType<typeof buildCanguro>>,
  hipopotamo: { build: buildHipopotamo } satisfies Baker<Parameters<typeof buildHipopotamo>, ReturnType<typeof buildHipopotamo>>,
  leon: { build: buildLeon } satisfies Baker<Parameters<typeof buildLeon>, ReturnType<typeof buildLeon>>,
  lobo: { build: buildLobo } satisfies Baker<Parameters<typeof buildLobo>, ReturnType<typeof buildLobo>>,
  mono: { build: buildMono } satisfies Baker<Parameters<typeof buildMono>, ReturnType<typeof buildMono>>,
  mapache: { build: buildMapache } satisfies Baker<Parameters<typeof buildMapache>, ReturnType<typeof buildMapache>>,
  rinoceronte: { build: buildRinoceronte } satisfies Baker<Parameters<typeof buildRinoceronte>, ReturnType<typeof buildRinoceronte>>,
  camello: { build: buildCamello } satisfies Baker<Parameters<typeof buildCamello>, ReturnType<typeof buildCamello>>,
  cabra: { build: buildCabra } satisfies Baker<Parameters<typeof buildCabra>, ReturnType<typeof buildCabra>>,
  bisonte: { build: buildBisonte } satisfies Baker<Parameters<typeof buildBisonte>, ReturnType<typeof buildBisonte>>,
  alacran: { build: buildAlacran } satisfies Baker<Parameters<typeof buildAlacran>, ReturnType<typeof buildAlacran>>,
  cangrejo: { build: buildCangrejo } satisfies Baker<Parameters<typeof buildCangrejo>, ReturnType<typeof buildCangrejo>>,
  ardilla: { build: buildArdilla } satisfies Baker<Parameters<typeof buildArdilla>, ReturnType<typeof buildArdilla>>,
  vestidor: { build: buildVestidor } satisfies Baker<Parameters<typeof buildVestidor>, ReturnType<typeof buildVestidor>>,
  armadillo: { build: buildArmadillo } satisfies Baker<Parameters<typeof buildArmadillo>, ReturnType<typeof buildArmadillo>>,
  // the strips are an InstancedMesh with a custom material: ship their data (the page rebuilds them, see UNPACK in ./bake)
  zopilote: { build: buildZopilote } satisfies Baker<Parameters<typeof buildZopilote>, ReturnType<typeof buildZopilote>>,
  loro: { build: buildLoro } satisfies Baker<Parameters<typeof buildLoro>, ReturnType<typeof buildLoro>>,
  paloma: { build: buildPaloma } satisfies Baker<Parameters<typeof buildPaloma>, ReturnType<typeof buildPaloma>>,
  pulpo: { build: buildPulpo } satisfies Baker<Parameters<typeof buildPulpo>, ReturnType<typeof buildPulpo>>,
  pinguino: { build: buildPinguino } satisfies Baker<Parameters<typeof buildPinguino>, ReturnType<typeof buildPinguino>>,
  iguana: { build: buildIguana } satisfies Baker<Parameters<typeof buildIguana>, ReturnType<typeof buildIguana>>,
  komodo: { build: buildKomodo } satisfies Baker<Parameters<typeof buildKomodo>, ReturnType<typeof buildKomodo>>,
  tucan: { build: buildTucan } satisfies Baker<Parameters<typeof buildTucan>, ReturnType<typeof buildTucan>>,
  cardenal: { build: buildCardenal } satisfies Baker<Parameters<typeof buildCardenal>, ReturnType<typeof buildCardenal>>,
  zorro: { build: buildZorro } satisfies Baker<Parameters<typeof buildZorro>, ReturnType<typeof buildZorro>>,
  cisne: { build: buildCisne } satisfies Baker<Parameters<typeof buildCisne>, ReturnType<typeof buildCisne>>,
  jabali: { build: buildJabali } satisfies Baker<Parameters<typeof buildJabali>, ReturnType<typeof buildJabali>>,
  alce: { build: buildAlce } satisfies Baker<Parameters<typeof buildAlce>, ReturnType<typeof buildAlce>>,
  arana: { build: buildArana } satisfies Baker<Parameters<typeof buildArana>, ReturnType<typeof buildArana>>,
  libelula: { build: buildLibelula } satisfies Baker<Parameters<typeof buildLibelula>, ReturnType<typeof buildLibelula>>,
  foca: { build: buildFoca } satisfies Baker<Parameters<typeof buildFoca>, ReturnType<typeof buildFoca>>,
  tapir: { build: buildTapir } satisfies Baker<Parameters<typeof buildTapir>, ReturnType<typeof buildTapir>>,
  delfin: { build: buildDelfin } satisfies Baker<Parameters<typeof buildDelfin>, ReturnType<typeof buildDelfin>>,
  rata: { build: buildRataPinata } satisfies Baker<Parameters<typeof buildRataPinata>, ReturnType<typeof buildRataPinata>>,
  tlacuache: { build: buildTlacuache } satisfies Baker<Parameters<typeof buildTlacuache>, ReturnType<typeof buildTlacuache>>,
  perezoso: { build: buildPerezoso } satisfies Baker<Parameters<typeof buildPerezoso>, ReturnType<typeof buildPerezoso>>,
  linterna: { build: buildLinterna } satisfies Baker<Parameters<typeof buildLinterna>, ReturnType<typeof buildLinterna>>,
  fox: { build: buildFox, pack: packFox } satisfies Baker<Parameters<typeof buildFox>, Fox>,
  hormiguero: { build: buildHormiguero } satisfies Baker<Parameters<typeof buildHormiguero>, ReturnType<typeof buildHormiguero>>,
  cobra: { build: buildCobra } satisfies Baker<Parameters<typeof buildCobra>, ReturnType<typeof buildCobra>>,
  morsa: { build: buildMorsa } satisfies Baker<Parameters<typeof buildMorsa>, ReturnType<typeof buildMorsa>>,
  ornitorrinco: { build: buildOrnitorrinco } satisfies Baker<Parameters<typeof buildOrnitorrinco>, ReturnType<typeof buildOrnitorrinco>>,
  equidna: { build: buildEquidna } satisfies Baker<Parameters<typeof buildEquidna>, ReturnType<typeof buildEquidna>>,
  caracol: { build: buildCaracol } satisfies Baker<Parameters<typeof buildCaracol>, ReturnType<typeof buildCaracol>>,
  bobo: { build: buildBobo } satisfies Baker<Parameters<typeof buildBobo>, ReturnType<typeof buildBobo>>,
  abeja: { build: buildAbeja } satisfies Baker<Parameters<typeof buildAbeja>, ReturnType<typeof buildAbeja>>,
  quetzal: { build: buildQuetzal } satisfies Baker<Parameters<typeof buildQuetzal>, ReturnType<typeof buildQuetzal>>,
}

export type BakerName = keyof typeof bakers
