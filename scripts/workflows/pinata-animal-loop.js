export const meta = {
  name: 'pinata-animal-loop',
  description: 'Builder loop for a Viva Piñata-style animal: the builder makes 2–3 variants and hands the user a link to each; the user picks, and the pick ends the run',
  whenToUse: 'Making a new piñata animal (or revising one) for the portfolio-pinata prototype',
  phases: [
    { title: 'Build', detail: 'builder sculpts 2–3 variants (or collapses to the user\'s pick) and renders every view' },
  ],
}

// args: { animal, repo, route, routeFile, views[], scratch, refs[] (reference image paths: approved sibling renders,
//   real-animal photos, game references), brief, lessons[], variants = 3, directions[]?, task?, pick?, round = 1,
//   bird = false (a bird: every variant gets the flap clip and a flap render),
//   lean = true (the pinata-builder agent type, .claude/agents; false falls back to general-purpose) }
//   — see docs/pinata-animals.md
//
// No verifier: the user judges. One launch is one build pass:
// - no pick: a VARIANT pass. The builder makes `variants` genuinely different takes (A, B, C…) behind ?variant= on
//   the route and renders comparison sheets. The run PAUSES (returns { paused: true, links, sheets, … }): send the user
//   the links and the sheets and let them decide. `task` is a revision request on an existing animal.
//   Shape and colours are separate build arguments (?variant= and ?palette=), so the user can open any variant's
//   shape in another's colours (?variant=B&palette=C) and the mix sheet shows every pairing.
// - pick = { variant, palette?, notes }: the FINAL pass. The builder collapses to the picked shape (in `palette`'s
//   colours when given), applies the notes and
//   renders every view; the run ends (returns { done: true, links, … }). That is the end of the verification.
// - pick with `directions`: the user wants another set of options, so the builder collapses to the pick and makes new
//   variants of it from those directions; the run pauses again.
// round numbers the passes (relaunch with result.resumeArgs); builder-notes.md in `scratch` carries the history.
const A = args
const VARIANTS = A.variants ?? 3
const ROUND = A.round ?? 1
const LETTERS = 'ABCDE'.slice(0, Math.min(Math.max(VARIANTS, 2), 5)).split('')
const BASE = `http://localhost:3003${A.route}`
const BIRD = !!A.bird
const PICKED = A.pick ? (A.pick.palette && A.pick.palette !== A.pick.variant ? `${A.pick.variant} in ${A.pick.palette}'s colours` : A.pick.variant) : ''
const kind = A.pick && !(A.directions ?? []).length ? 'final' : 'variants'

const BUILD_SCHEMA = {
  type: 'object',
  properties: {
    images: { type: 'array', items: { type: 'string' }, description: 'absolute paths of every render (comparison sheets first on a variant pass, then full views, then close-ups)' },
    sheets: { type: 'array', items: { type: 'string' }, description: 'variant pass: the side-by-side comparison sheets (one per view, the face, the mix grid, and the flap for a bird); on the final pass, one contact sheet of every view' },
    variants: { type: 'array', items: { type: 'object', properties: { variant: { type: 'string' }, idea: { type: 'string' } }, required: ['variant', 'idea'] }, description: 'variant pass: each variant and the idea it tries, one line; empty on the final pass' },
    summary: { type: 'string', description: 'what changed this pass (files, parts, key constants), 3-8 lines' },
    knownIssues: { type: 'array', items: { type: 'string' } },
    perf: { type: 'array', items: { type: 'object', properties: { variant: { type: 'string', description: 'the letter (A, B…), as in variants; the picked letter on the final pass' }, triangles: { type: 'number' }, calls: { type: 'number' }, verdict: { type: 'string', enum: ['ok', 'warn', 'fail'] } }, required: ['variant', 'triangles', 'calls', 'verdict'] }, description: 'the animal gate (scripts/perf/animals.mjs) per variant; one entry on the final pass' },
  },
  required: ['images', 'sheets', 'variants', 'summary', 'knownIssues', 'perf'],
}

const SETUP = `
## Setup (read carefully)
- Worktree: ${A.repo} (branch prototype/pinata-animals). Never touch /Users/gerardogalan/Code/portfolio (another checkout with the user's uncommitted work). Do NOT commit; the orchestrator commits.
- The dev server is already running at http://localhost:3003 (\`pnpm animales\`) — don't start, stop or restart it.
- The full process and its pitfalls: docs/pinata-animals.md — read it first.
- Template to follow: the burro, src/pinata/prototype/burro/ (burro.ts builds one continuous SDF body with ../paper/sdf.ts — ellipsoid, tube, squashed, smin — carves the face, meshes it with surface nets, paints a region grid per part for the colour bands and gives eye specs; BurroStage.tsx rigs it with bones, animates it with clips and the animation panel, adds Eye (../paper/Eye.tsx), outline flaps (../paper/flaps.ts) and the paper material; src/routes/prototype.burro.tsx is the route). For a bird, also the gallo (src/pinata/prototype/gallo/: a beak that opens, hinged wing pieces, the flap clip); for a swimmer, the tiburón. Models are baked on the dev server: register the builder in src/pinata/prototype/paper/bakers.ts and load it with useBaked (../paper/bake.ts), like the burro. After an edit the first page load rebuilds (seconds); scripts/pinata/shoot.mjs waits for the /__pinata/bake requests to finish.
- Paper: the default look is ?paper=relief (tileMaterial with RELIEF, the tile mosaic with per-tile relief normals), outline flaps on by default, same as the other animals. Support ?paper=tiles|relief|strips and ?knobs= like the burro route. Bare regions (hooves, nose, mouth inside) get plain colour.
- Route: ${A.route} (a TanStack file route, src/routes/${A.routeFile}, ssr: false, like prototype.burro.tsx), with ?view=${A.views.join('|')} and ?freeze=1 for a fixed pose for screenshots. validateSearch takes literals only, \`z.enum(['A', 'B', 'C'] as const satisfies typeof VARIANTS)\` with \`import type\`, never a value import from the builder or the Stage in validateSearch (the Stage import for \`component\` stays; the router splits it out) (\`node scripts/routes/eager.mjs\` checks it). Canvas gl={{ alpha: false }} with a scene background. Eyes attached through a portal must be keyed by the rig (see the burro) and hidden only per-frame when facing well away from the live camera.
- Animation panel (required): wire paper/AnimPanel.tsx like burro/BurroStage.tsx — an AnimSpec with a way of moving (walk, swim, slither, fly), an idle, an eat clip, a flap clip for a bird, and one clip that suits the animal, one slider per motion, useAnimControls(spec, { hidden: freeze, clip }), advance() in useFrame, <SceneStats> in the Canvas, the panel after it, ?clip= on the route, and the animal added to PINATAS.
- Eat clip (required, easy to miss): the mouth visibly OPENS. A jaw bone weighted to the lower lip and chin, a dark mouth interior behind the lips so the gap reads as open; head dips, jaw opens wide, a few chews, back up. A mouth groove that never parts fails. The camera sees through the gap of an open mouth where the real animal has no cheeks (never a dark wall filling it), and teeth stay seated under the lips, never poking through them.
- Birds (required for every bird, flightless ones too): a flap clip where the wings visibly lift off the flanks, open, beat a few strokes and fold back. A wing sculpted into the body can't move, so build each wing as rigid pieces meshed on their own, hinged at the shoulder and split at the wrist (src/pinata/prototype/gallo/gallo.ts: wingPieces, wingRig, flapPose; the pato too). Wings that never leave the body fail.
- Proportions: the real animal's anatomy in the silhouette, stylised in the head, eyes and paper. Stand the feet under the body's mass even where the real animal's sit further back (the pato's legs went under the rear third and read as too far back). Size signature features (ears, horns, crests) from the photos, not from the brief's adjectives: "huge" ears came out too big in all three xolo variants.
- Code: TypeScript strict with noUncheckedIndexedAccess (\`pnpm exec tsc --noEmit -p .\` must pass), CSS Modules only (no Tailwind, ever), match the existing files' style and comment density, files clearly marked PROTOTYPE.
- Renders: scratch dir ${A.scratch} (create it). Shoot with \`node scripts/pinata/shoot.mjs ${A.route} <out-prefix> <name>:<view>[+query]:full|x,y,w,h|walk ...\` (frozen full views, 3× close-up clips, a 4-frame walk strip; exits 1 on page errors; extra query params after +, comma-separated, e.g. side+variant=B or threequarter+variant=B,palette=C) and combine with \`node scripts/pinata/sheet.mjs <out.png> <columns> <cell-width> <image> ...\`.
- The user's machine: other builders run in parallel and the user is working on it. Run every type-check as \`node scripts/pinata/slot.mjs tsc pnpm exec tsc --noEmit -p .\` and any Node script that builds a mesh as \`node scripts/pinata/slot.mjs node node <script>\` (they wait for a free slot and run at low priority); shoot.mjs takes a slot by itself. Never run several shoot.mjs or tsc at once in the background, never start your own browser or server; batch your shots into few shoot.mjs calls (one call takes many shots) and type-check when a step is done, not after every edit.
- The animal gate: after the renders, run \`node scripts/perf/animals.mjs ${A.route}${kind === 'variants' ? ' ' + LETTERS.map((v) => 'variant=' + v).join(' ') : ''}\`${kind === 'variants' ? '' : ' (no query: the final pass has one version)'} (GL counts of each page against 25k triangles / 15 calls; it takes a shoot slot itself, so don't wrap it). A FAIL (above 27.5k triangles or 16.5 calls) is reported, not hidden: list it in knownIssues with the counts${kind === 'variants' ? " and, if you can, trim it first (the skill's geometry budget)" : "; on this final pass don't trim the picked look unless the notes ask, just report it"}.
- Time matters: make the changes the feedback asks for, don't re-polish parts nobody flagged, and don't re-render close-ups nobody needs.
`

const BRIEF = `
## The animal
${A.brief}

## What the user has taught us (hard rules)
${A.lessons.map((l) => '- ' + l).join('\n')}
`

const SELF_CHECK = `
## Check your own renders (no one else checks them before the user does)
Open every sheet first (${kind === 'final' ? 'the contact sheet' : `the comparison sheets, the mix sheet${BIRD ? ', the flap sheet' : ''}`}), then at full resolution the face and eat close-ups${kind === 'final' ? `, every close-up of something the notes mention${BIRD ? ', the flap renders' : ''}` : ''} and the walk strip:
those are required. Open a single full view only where a sheet shows something to look at closer. Fix, before you finish:
floating or detached parts, holes, torn seams, lumps, broken bands, missing eyes, anything boxy, a mouth that doesn't visibly
open in the eat clip,${BIRD ? ' wings that stay on the body in the flap clip,' : ''} the wrong
animal at a glance. List anything you couldn't fix in knownIssues; the user sees that list next to the links.`

let feedback
if (A.pick) {
  feedback = `
## Pass ${ROUND}: the USER picked variant ${PICKED}
User notes — they outrank everything else, the brief included: ${A.pick.notes || '(none)'}
Collapse to ${PICKED} FIRST: it becomes the only version; delete the other variants' code and the variant and palette switches${kind === 'variants' ? ` (the new variants below then branch from it)` : ''}.
Previous passes' builder notes are in ${A.scratch}/builder-notes.md — read them first so you don't undo earlier work.`
} else if (A.task) {
  feedback = `
## Pass ${ROUND}: a revision of the existing animal
What the user asked for: ${A.task}
Start from the current model; the variants are different answers to that request, everything else stays as it is.`
} else {
  feedback = `
## Pass ${ROUND}: build it from scratch
Create the model, the stage, the route and the bakers entry. Look at the references to match the real animal and the sibling animals' world (paper, eyes, lighting, scale): ${(A.refs ?? []).join(', ')}.`
}

const directions = (A.directions ?? []).length
  ? A.directions
  : [
      'A: the real animal, its true proportions from the reference photos',
      'B: a toy (a big head, short legs, a round body)',
      'C: a third BODY PLAN of the SAME animal, not A with a tweak and not a cousin species: another real breed, subspecies, sex or build of it, or a clearly different proportion family, still that animal at a glance; the fiesta look belongs to its palette, not its shape',
    ]

const deliverables = kind === 'variants'
  ? `## Deliverables this pass (a VARIANT pass: ${LETTERS.join(', ')})
1. Make ${LETTERS.length} variants, ${LETTERS.join(', ')}, as a \`variant\` build argument: the geometry builder takes it (bakers.ts passes it through, so each variant bakes separately), the stage/rig handles each, and the route reads ?variant=${LETTERS.join('|')} (zod, default ${LETTERS[0]}). Variants share the rig, clips and panel, but each SHAPE is a different body: it must read as a different model in silhouette at thumbnail size (outline, proportions, posture), never one shape with a tweak or added decoration. The user has found A and C "too similar a model" on many animals, where C was "A carried prouder", "A with a longer neck" or "A with streamers"; the fiesta look belongs to the palette, which fits any shape. Before you finish, look at the side-view comparison sheet scaled down and redo any shape that reads like another. The user opens each one live at ${BASE}?variant=<V>, so every variant must load there with no page errors.
   Keep each variant's colours (palette and where its bands, spots and masks go) as a SEPARATE \`palette\` build argument, defaulting to the variant: the route reads ?palette=${LETTERS.join('|')}, and ${BASE}?variant=B&palette=C shows B's shape in C's colours, and the animation panel gets Shape and Colours menus that write both back to the URL (the user picks in the panel; a URL-only option reads as missing). The user usually takes one variant's shape with another's colours, so every pairing must load and look painted on purpose: place markings relative to the parts (tile rows, a part's own axis), not at absolute coordinates that only fit their own shape. Directions:
${directions.map((d) => '   - ' + d).join('\n')}
   The hard rules (eyes, a mouth that opens in the eat clip,${BIRD ? ' wings that open and beat in the flap clip,' : ''} no floating parts) apply to every variant; the rig, clips and panel are shared.
2. Render, for EACH variant, every view (${A.views.join(', ')}) with ?freeze=1 to ${A.scratch}/round${ROUND}-<V>-<view>.png, a face close-up to ${A.scratch}/round${ROUND}-<V>-close-face.png and the mouth open mid-eat (?clip=eat) to ${A.scratch}/round${ROUND}-<V>-close-eat.png. Then comparison sheets with sheet.mjs, variants side by side in order (${LETTERS.length} columns): ${A.scratch}/round${ROUND}-cmp-<view>.png per view and ${A.scratch}/round${ROUND}-cmp-face.png. A mix grid of the threequarter view, ${A.scratch}/round${ROUND}-cmp-mix.png: ${LETTERS.length} columns (the shapes) × ${LETTERS.length} rows (the palettes), each cell ?variant=<shape>&palette=<palette>.${BIRD ? ` The flap: for each variant, the wings fully open mid-flap (?clip=flap with ?freeze=1&at=<s> at the widest stroke) from the front and the side, to ${A.scratch}/round${ROUND}-<V>-flap-<view>.png, and a sheet of them side by side, ${A.scratch}/round${ROUND}-cmp-flap.png.` : ''} One walk strip for variant ${LETTERS[0]} is enough: ${A.scratch}/round${ROUND}-${LETTERS[0]}-walk.png.
3. The type-check (through slot.mjs) passes; no page errors in the renders.
4. Append what you did and why to ${A.scratch}/builder-notes.md (pass ${ROUND} section, short; one line per variant).
Return the images (sheets first), the sheets, each variant's idea in one plain line the user can choose by (say what its shape tries and what its colours try, since they can be picked apart), a short summary, known issues and perf (the animal gate's triangles, calls and verdict per variant).`
  : `## Deliverables this pass (the FINAL pass)
1. Make the changes the user's notes ask for, and nothing nobody asked for.
2. Render every view (${A.views.join(', ')}) with ?freeze=1 to ${A.scratch}/round${ROUND}-<view>.png; a face close-up (${A.scratch}/round${ROUND}-close-face.png) and the mouth open mid-eat (?clip=eat, ${A.scratch}/round${ROUND}-close-eat.png);${BIRD ? ` the wings fully open mid-flap from the front and the side (?clip=flap, ${A.scratch}/round${ROUND}-flap-<view>.png);` : ''} close-ups of anything the notes mention, as ${A.scratch}/round${ROUND}-close-<what>.png; a 4-frame walk strip of the animated (not frozen) side view, ${A.scratch}/round${ROUND}-walk.png. Then one contact sheet of the views and the face, ${A.scratch}/round${ROUND}-sheet.png.
3. The type-check (through slot.mjs) passes; no page errors in the renders; no \`variant\` or \`palette\` switch left in the code or the route.
4. Append what you did and why to ${A.scratch}/builder-notes.md (pass ${ROUND} section, short).
Return the image list, the contact sheet in sheets, variants empty, a short summary, known issues and perf (the animal gate's one entry).`

phase('Build')
const build = await agent(
  `You are the BUILDER making a procedural 3D piñata animal for a React Three Fiber prototype of a Viva Piñata–style garden game. There is no verifier: the user looks at your renders and opens the live page, and decides.
${SETUP}${BRIEF}${feedback}
${SELF_CHECK}

${deliverables}`,
  { label: `build r${ROUND}${kind === 'variants' ? ' variants' : ' final'}`, phase: 'Build', schema: BUILD_SCHEMA, agentType: A.lean === false ? 'general-purpose' : 'pinata-builder' },
)
if (!build) return { failed: true, round: ROUND }

if (kind === 'variants') {
  const links = build.variants.map((v) => {
    const p = build.perf.find((x) => x.variant.replace(/^variant=/, '') === v.variant)
    return { variant: v.variant, idea: v.idea, url: `${BASE}?variant=${v.variant}`, triangles: p?.triangles, calls: p?.calls }
  })
  // any shape in any variant's colours: ?variant=<shape>&palette=<colours>
  const mixUrl = `${BASE}?variant=<shape>&palette=<colours>`
  log(`pass ${ROUND}: ${links.length} variants ready for the user to pick`)
  return {
    paused: true,
    round: ROUND,
    links,
    mixUrl,
    sheets: build.sheets,
    summary: build.summary,
    knownIssues: build.knownIssues,
    perf: build.perf,
    // relaunch with { ...args, ...resumeArgs, pick: { variant, palette?, notes } } once the user has picked
    // (add directions to the relaunch only when the user asks for another set of options)
    resumeArgs: { round: ROUND + 1, directions: [] },
    build,
  }
}
log(`pass ${ROUND}: collapsed to ${PICKED}, done`)
return {
  done: true,
  round: ROUND,
  links: [{ variant: A.pick.variant, url: BASE, triangles: build.perf[0]?.triangles, calls: build.perf[0]?.calls }],
  sheets: build.sheets,
  summary: build.summary,
  knownIssues: build.knownIssues,
  perf: build.perf,
  build,
}
