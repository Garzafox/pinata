export const meta = {
  name: 'pinata-animal-loop',
  description: 'Builder/verifier loop that sculpts a Viva Piñata-style animal in the pinata prototype until an image-only verifier approves it',
  whenToUse: 'Making a new piñata animal (or revising one) for the portfolio-pinata prototype',
  phases: [
    { title: 'Build', detail: 'builder sculpts the model and renders every view' },
    { title: 'Verify', detail: 'image-only verifier scores the renders and lists fixes' },
  ],
}

// args: { animal, repo, route, routeFile, views[], scratch, refs[] (reference image paths: approved sibling renders,
//   game references), brief, lessons[], rounds = 8, target = 8, seed?, startRound = 1 } — see docs/pinata-animals.md
// seed: a previous verifier report (a revision: the first round fixes its must-fix list instead of building from
// scratch); startRound numbers the rounds (and their renders) on from an earlier run.
const A = args
const ROUNDS = A.rounds ?? 8
const TARGET = A.target ?? 8
const START = A.startRound ?? 1

const BUILD_SCHEMA = {
  type: 'object',
  properties: {
    images: { type: 'array', items: { type: 'string' }, description: 'absolute paths of every render the verifier should see (full views first, then close-ups)' },
    summary: { type: 'string', description: 'what changed this round (files, parts, key constants), 3-8 lines' },
    knownIssues: { type: 'array', items: { type: 'string' } },
  },
  required: ['images', 'summary', 'knownIssues'],
}

const VERIFY_SCHEMA = {
  type: 'object',
  properties: {
    score: { type: 'number', description: 'overall 1-10: does this belong in Viva Piñata, and does it meet the brief' },
    views: { type: 'array', items: { type: 'object', properties: { view: { type: 'string' }, score: { type: 'number' }, notes: { type: 'string' } }, required: ['view', 'score', 'notes'] } },
    mustFix: { type: 'array', items: { type: 'string' }, description: 'concrete, visible defects to fix next round, most important first; empty only if none' },
    niceToHave: { type: 'array', items: { type: 'string' } },
    verdict: { type: 'string' },
  },
  required: ['score', 'views', 'mustFix', 'niceToHave', 'verdict'],
}

const SETUP = `
## Setup (read carefully)
- Worktree: ${A.repo} (branch prototype/pinata-animals). Never touch /Users/gerardogalan/Code/portfolio (another checkout with the user's uncommitted work). Do NOT commit; the orchestrator commits.
- The dev server is already running at http://localhost:3003 (\`pnpm animales\`) — don't start, stop or restart it.
- The full process and its pitfalls: docs/pinata-animals.md — read it first.
- Template to follow: the colibrí, src/pinata/prototype/colibri/ (bird.ts builds one continuous SDF body with ../paper/sdf.ts — ellipsoid, tube, squashed, smin — meshed with surface nets, a region grid painted per part for the colour bands, eye specs; ColibriStage.tsx rigs it with bones, animates it, adds Eye (../paper/Eye.tsx), outline flaps (../paper/flaps.ts) and the paper material). Also study the fox, src/pinata/prototype/pretztail/fox.ts, for four legs, carved nostrils and a mouth sculpted into the SDF. Models are baked on the dev server: register the builder in src/pinata/prototype/paper/bakers.ts and load it with useBaked (../paper/bake.ts), like the colibrí. After an edit the first page load rebuilds (seconds); scripts/pinata/shoot.mjs waits for the /__pinata/bake requests to finish.
- Paper: the default look is ?paper=relief (tileMaterial with RELIEF, the tile mosaic with per-tile relief normals), outline flaps on by default, same as the other animals. Support ?paper=tiles|relief|strips and ?knobs= like the colibrí route. Bare regions (hooves, nose, mouth inside) get plain colour.
- Route: ${A.route} (a TanStack file route, src/routes/${A.routeFile}, ssr: false, like prototype.colibri.tsx), with ?view=${A.views.join('|')} and ?freeze=1 for a fixed pose for screenshots. Canvas gl={{ alpha: false }} with a scene background. Eyes attached through a portal must be keyed by the rig (see the colibrí) and hidden only per-frame when facing well away from the live camera.
- Animation panel (required): wire paper/AnimPanel.tsx like burro/BurroStage.tsx — an AnimSpec with a walk, an idle, an eat clip and one clip that suits the animal, one slider per motion, useAnimControls(spec, { hidden: freeze, clip }), advance() in useFrame, <SceneStats> in the Canvas, the panel after it, ?clip= on the route, and the animal added to PINATAS.
- Eat clip (required, easy to miss): the mouth visibly OPENS. A jaw bone weighted to the lower lip and chin, a dark mouth interior behind the lips so the gap reads as open; head dips, jaw opens wide, a few chews, back up. A mouth groove that never parts fails.
- Code: TypeScript strict with noUncheckedIndexedAccess (\`pnpm exec tsc --noEmit -p .\` must pass), CSS Modules only (no Tailwind, ever), match the existing files' style and comment density, files clearly marked PROTOTYPE.
- Renders: scratch dir ${A.scratch} (create it). Shoot with \`node scripts/pinata/shoot.mjs ${A.route} <out-prefix> <name>:<view>[+query]:full|x,y,w,h|walk ...\` (frozen full views, 3× close-up clips, a 4-frame walk strip; exits 1 on page errors) and combine with \`node scripts/pinata/sheet.mjs\`.
`

const BRIEF = `
## The animal
${A.brief}

## What the user has taught us (hard rules)
${A.lessons.map((l) => '- ' + l).join('\n')}
`

const history = A.seed ? [{ round: START - 1, build: null, verify: A.seed }] : []
let approved = false

for (let round = START; round < START + ROUNDS && !approved; round++) {
  const last = history[history.length - 1]
  const feedback = last
    ? `
## Round ${round}: fix what the verifier found in round ${round - 1} (score ${last.verify.score}/10)
Verdict: ${last.verify.verdict}
Must fix (all of these, in order):
${last.verify.mustFix.map((m, i) => `${i + 1}. ${m}`).join('\n')}
Nice to have:
${last.verify.niceToHave.map((m) => '- ' + m).join('\n')}
Per view:
${last.verify.views.map((v) => `- ${v.view} (${v.score}/10): ${v.notes}`).join('\n')}
Previous rounds' builder notes are in ${A.scratch}/builder-notes.md — read them first so you don't undo earlier fixes.`
    : `
## Round 1: build it from scratch
Create the model, the stage, the route and the bakers entry. Look at the sibling renders to match their world (paper, eyes, lighting, scale): ${(A.refs ?? []).join(', ')}.`

  phase('Build')
  const build = await agent(
    `You are the BUILDER in a builder/verifier loop making a new procedural 3D piñata animal for a React Three Fiber prototype of a Viva Piñata–style garden game. A separate verifier judges ONLY your images, so what the renders show is what counts.
${SETUP}${BRIEF}${feedback}

## Deliverables this round
1. Make the changes. Check every view after each significant change, and look at your own renders critically before finishing: floating or detached parts, holes, seams, lumps, broken bands, missing eyes, anything boxy.
2. Render every view (${A.views.join(', ')}) with ?freeze=1 to ${A.scratch}/round${round}-<view>.png, plus close-ups (dolly in) of the head/face (eyes, nostrils, mouth, and the mouth open mid-eat with ?clip=eat), the legs/hooves, and anything the feedback mentions, as ${A.scratch}/round${round}-close-<what>.png. Also a short walk-cycle strip: 4 frames of the animated (not frozen) side view in one image, ${A.scratch}/round${round}-walk.png.
3. \`pnpm exec tsc --noEmit -p .\` passes; no page errors in the renders.
4. Append what you did and why to ${A.scratch}/builder-notes.md (round ${round} section, short).
Return the image list, a short summary and known issues.`,
    { label: `build r${round}`, phase: 'Build', schema: BUILD_SCHEMA, agentType: 'general-purpose' },
  )
  if (!build) break

  phase('Verify')
  const verify = await agent(
    `You are the VERIFIER in a builder/verifier loop. Judge a procedural 3D piñata animal from IMAGES ONLY. Do not read, search or run any code, and don't open any file except the images listed here — your judgment must rest only on what is visible.

${BRIEF}

## Images to judge (open every one with the Read tool)
${build.images.map((p) => '- ' + p).join('\n')}

For style reference (open a couple): ${(A.refs ?? []).join(', ')}.

The builder's own summary (claims — verify them against the images, don't trust them): ${build.summary}
Builder's known issues: ${build.knownIssues.join('; ') || 'none listed'}

Be demanding and specific, like an art director. Score each view 1–10 and overall 1–10 for "this is an appealing ${A.animal} that belongs in Viva Piñata and meets the brief and hard rules". A score of ${TARGET}+ means you'd show it to the user as done. Must-fix items must be concrete and visible ("the left ear's base floats 1–2 px above the skull in the threequarter view", "the muzzle is a sphere with no jaw line — sculpt a jaw"), ordered by importance; leave mustFix empty only if nothing important is left. If no image shows the mouth visibly open (the eat clip), that is a must-fix.`,
    { label: `verify r${round}`, phase: 'Verify', schema: VERIFY_SCHEMA, agentType: 'general-purpose' },
  )
  if (!verify) break
  history.push({ round, build, verify })
  log(`round ${round}: ${verify.score}/10, ${verify.mustFix.length} must-fix`)
  approved = verify.score >= TARGET && verify.mustFix.length === 0
}

const rounds = history.filter((h) => h.build)
if (!approved) log(`stopped after ${rounds.length} rounds without reaching ${TARGET}/10 with no must-fix items`)
return { approved, rounds }
