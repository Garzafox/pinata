export const meta = {
  name: 'pinata-animal-loop',
  description: 'Builder/verifier loop for a Viva Piñata-style animal: variant rounds (the user or the verifier picks one) and fix rounds judged against the previous round',
  whenToUse: 'Making a new piñata animal (or revising one) for the portfolio-pinata prototype',
  phases: [
    { title: 'Build', detail: 'builder sculpts the model (or 2–3 variants of it) and renders every view' },
    { title: 'Verify', detail: 'image-only verifier compares against the previous round, picks a variant, lists fixes' },
  ],
}

// args: { animal, repo, route, routeFile, views[], scratch, refs[] (reference image paths: approved sibling renders,
//   real-animal photos, game references), brief, lessons[], rounds = 4, target = 7, variants = 3,
//   userPick = 'first' | 'always' | 'never', seed?, pick?, before?, scores?, startRound = 1 } — see docs/pinata-animals.md
//
// Two kinds of round:
// - variants: the builder makes `variants` genuinely different takes (A, B, C…) behind ?variant= on the route; the
//   verifier compares them side by side, recommends one and says what to carry forward. Round 1 of a new animal is
//   always one. With userPick 'first' the run PAUSES after its first variant round, a revision's too (returns { paused: true, … })
//   so the user picks; relaunch with seed = the returned verify, pick = { variant, notes }, startRound = round + 1.
//   With 'always' it pauses after every variant round; with 'never' the verifier's pick stands.
// - fix: the builder collapses to the winning variant (if any) and fixes the must-fix list; the verifier sees the
//   previous round's images as BEFORE and says whether this round is better, the same or worse.
// The verifier asks for a variant round (next: 'variants', with directions) when the top problem is a design choice.
// Stops when the score reaches `target` with no blocker left, when the score plateaus (the last two rounds' best is
// under 0.5 above the best before them), or after `rounds`.
// seed: a previous verifier report (a revision: the first round fixes its must-fix list); before: that report's
// images, for the BEFORE comparison; scores: earlier scores, for the plateau check; startRound numbers the rounds on.
const A = args
const ROUNDS = A.rounds ?? 4
const TARGET = A.target ?? 7
const VARIANTS = A.variants ?? 3
const USER_PICK = A.userPick ?? 'first'
const START = A.startRound ?? 1
const LETTERS = 'ABCDE'.slice(0, Math.min(Math.max(VARIANTS, 1), 5)).split('')

const BUILD_SCHEMA = {
  type: 'object',
  properties: {
    images: { type: 'array', items: { type: 'string' }, description: 'absolute paths of every render the verifier should see (comparison sheets first on a variant round, then full views, then close-ups)' },
    sheets: { type: 'array', items: { type: 'string' }, description: 'variant rounds: the side-by-side comparison sheets (one per view, plus the face); empty on a fix round' },
    variants: { type: 'array', items: { type: 'object', properties: { variant: { type: 'string' }, idea: { type: 'string' } }, required: ['variant', 'idea'] }, description: 'variant rounds: each variant and the idea it tries, one line; empty on a fix round' },
    summary: { type: 'string', description: 'what changed this round (files, parts, key constants), 3-8 lines' },
    knownIssues: { type: 'array', items: { type: 'string' } },
  },
  required: ['images', 'sheets', 'variants', 'summary', 'knownIssues'],
}

const VERIFY_SCHEMA = {
  type: 'object',
  properties: {
    score: { type: 'number', description: 'overall 1-10 (on a variant round: the recommended variant\'s score)' },
    vsPrevious: { type: 'string', enum: ['better', 'same', 'worse', 'n/a'], description: 'this round (its winner) against the BEFORE images; n/a when there are none' },
    regressions: { type: 'array', items: { type: 'string' }, description: 'what got worse since BEFORE, concretely' },
    winner: { type: 'string', description: 'variant rounds: the recommended variant letter; empty on a fix round' },
    variantNotes: { type: 'array', items: { type: 'object', properties: { variant: { type: 'string' }, score: { type: 'number' }, notes: { type: 'string' } }, required: ['variant', 'score', 'notes'] }, description: 'variant rounds: every variant, its score and what is worth keeping from it; empty on a fix round' },
    views: { type: 'array', items: { type: 'object', properties: { view: { type: 'string' }, score: { type: 'number' }, notes: { type: 'string' } }, required: ['view', 'score', 'notes'] } },
    mustFix: {
      type: 'array',
      maxItems: 5,
      description: 'at most 5 concrete, visible problems for the next round, most important first',
      items: { type: 'object', properties: { item: { type: 'string' }, kind: { type: 'string', enum: ['blocker', 'design', 'polish'] } }, required: ['item', 'kind'] },
    },
    next: { type: 'string', enum: ['fix', 'variants'], description: 'variants when the top problem is a design choice with more than one plausible answer; otherwise fix' },
    directions: { type: 'array', items: { type: 'string' }, description: 'when next is variants: 2-3 distinct directions to try, one line each' },
    verdict: { type: 'string' },
  },
  required: ['score', 'vsPrevious', 'regressions', 'winner', 'variantNotes', 'views', 'mustFix', 'next', 'directions', 'verdict'],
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
- Renders: scratch dir ${A.scratch} (create it). Shoot with \`node scripts/pinata/shoot.mjs ${A.route} <out-prefix> <name>:<view>[+query]:full|x,y,w,h|walk ...\` (frozen full views, 3× close-up clips, a 4-frame walk strip; exits 1 on page errors; extra query params after +, e.g. side+variant=B) and combine with \`node scripts/pinata/sheet.mjs <out.png> <columns> <cell-width> <image> ...\`.
- Time matters: make the changes the feedback asks for, don't re-polish parts nobody flagged, and don't re-render close-ups nobody needs.
`

const BRIEF = `
## The animal
${A.brief}

## What the user has taught us (hard rules)
${A.lessons.map((l) => '- ' + l).join('\n')}
`

const CALIBRATION = `
## How to score (calibrated — read this)
The reference renders are animals the user has approved; on this scale they score about 7–7.5. So:
- 7 = as finished and appealing as those references — ready to show the user, who polishes by hand.
- 8 = clearly better than them. 5–6 = recognisable but with visible problems. Below 5 = broken or the wrong animal.
Score the whole animal, not its worst detail; polish items don't hold a score below 7.
Must-fix: at most 5, most important first, each concrete and visible ("the left ear's base floats 1–2 px above the skull in the threequarter view"), each tagged:
- blocker: broken, or a hard rule missed — detached or floating parts, holes, torn seams, missing eyes, no image shows the mouth visibly open in the eat clip, the wrong animal at a glance;
- design: a shape or proportion choice (head, ears, legs, silhouette, markings);
- polish: everything else.
Set next to "variants" (with 2–3 distinct directions) only when the top problem is a design choice with more than one plausible answer, or when BEFORE shows the builder already failed to fix it in place; otherwise "fix".`

/** the previous round's images a verifier should compare against (the winner's only, after a variant round) */
function beforeImages(prev) {
  if (!prev) return A.before ?? []
  const imgs = prev.build ? prev.build.images : (A.before ?? [])
  const w = prev.verify.winner
  if (!w) return imgs
  const mine = imgs.filter((p) => p.includes(`-${w}-`))
  return mine.length ? mine : imgs
}

function listFixes(v) {
  return v.mustFix.map((m, i) => `${i + 1}. [${m.kind}] ${m.item}`).join('\n') || '(none)'
}

/** a verifier report with every field present (an older report's must-fix list is plain strings) */
function normalize(v) {
  return {
    score: v.score, vsPrevious: v.vsPrevious ?? 'n/a', regressions: v.regressions ?? [], winner: v.winner ?? '',
    variantNotes: v.variantNotes ?? [], views: v.views ?? [], next: v.next ?? 'fix', directions: v.directions ?? [],
    verdict: v.verdict ?? '',
    mustFix: (v.mustFix ?? []).map((m) => (typeof m === 'string' ? { item: m, kind: 'design' } : m)),
  }
}

const seed = A.seed ? { ...normalize(A.seed), winner: A.pick ? A.pick.variant : (A.seed.winner ?? '') } : null
const history = seed ? [{ round: START - 1, build: null, verify: seed }] : []
const scores = [...(A.scores ?? []), ...(seed ? [seed.score] : [])]
let stop = null

for (let round = START; round < START + ROUNDS && !stop; round++) {
  const last = history[history.length - 1]
  // never end a run on a variant round the user won't pick from: the last round is a fix round, which collapses
  const final = round === START + ROUNDS - 1 && last
  const kind = LETTERS.length < 2 || final ? 'fix' : !last || last.verify.next === 'variants' ? 'variants' : 'fix'
  const w = last ? last.verify.winner : ''

  let feedback
  if (!last) {
    feedback = `
## Round ${round}: build it from scratch
Create the model, the stage, the route and the bakers entry. Look at the references to match the real animal and the sibling animals' world (paper, eyes, lighting, scale): ${(A.refs ?? []).join(', ')}.`
  } else {
    const userPick = round === START && A.pick
      ? `
### The USER picked variant ${A.pick.variant}${seed.winner !== A.seed.winner ? ` (the verifier had recommended ${A.seed.winner})` : ''}
User notes — these outrank everything the verifier says: ${A.pick.notes || '(none)'}`
      : ''
    const variantNotes = last.verify.variantNotes.length
      ? `\nPer variant (graft anything worth keeping from the others into ${w}):\n${last.verify.variantNotes.map((v) => `- ${v.variant} (${v.score}/10): ${v.notes}`).join('\n')}`
      : ''
    const regress = last.verify.vsPrevious === 'worse' || last.verify.regressions.length
      ? `\nRegressions the verifier saw (round ${round - 1} vs the round before; ${last.verify.vsPrevious}) — undo or rethink these FIRST:\n${last.verify.regressions.map((r) => '- ' + r).join('\n') || '- (overall worse, no single cause named)'}`
      : ''
    feedback = `
## Round ${round}: ${kind === 'variants' ? 'variants' : 'fix'} — from round ${round - 1} (score ${last.verify.score}/10)${userPick}
${w ? `Collapse to variant ${w} FIRST: it becomes the only version; delete the other variants' code and the variant switch (unless you make new variants below, which then branch from ${w}).\n` : ''}Verdict: ${last.verify.verdict}${variantNotes}${regress}
Must fix (in order; blockers are non-negotiable):
${listFixes(last.verify)}
Per view:
${last.verify.views.map((v) => `- ${v.view} (${v.score}/10): ${v.notes}`).join('\n')}
Previous rounds' builder notes are in ${A.scratch}/builder-notes.md — read them first so you don't undo earlier fixes.`
  }

  const directions = !last
    ? (A.directions ?? []).length
      ? A.directions
      : ['you choose: genuinely different takes on the silhouette, the head and the signature feature, each faithful to the brief and the real-animal references (not ±10% of one number)']
    : last.verify.directions

  const deliverables = kind === 'variants'
    ? `## Deliverables this round (a VARIANT round: ${LETTERS.join(', ')})
1. Make ${LETTERS.length} variants, ${LETTERS.join(', ')}, as a \`variant\` build argument: the geometry builder takes it (bakers.ts passes it through, so each variant bakes separately), the stage/rig handles each, and the route reads ?variant=${LETTERS.join('|')} (zod, default ${LETTERS[0]}). Variants share everything except the parts in question, and each is a genuinely different direction. Directions:
${directions.map((d) => '   - ' + d).join('\n')}
   ${round === START && !last ? 'The blockers (eyes, mouth that opens in the eat clip, no floating parts) apply to every variant; the rig, clips and panel are shared.' : 'Fix the blockers from the list above in the shared code too.'}
2. Render, for EACH variant, every view (${A.views.join(', ')}) with ?freeze=1 to ${A.scratch}/round${round}-<V>-<view>.png and a face close-up to ${A.scratch}/round${round}-<V>-close-face.png. Then comparison sheets with sheet.mjs, variants side by side in order (${LETTERS.length} columns): ${A.scratch}/round${round}-cmp-<view>.png per view and ${A.scratch}/round${round}-cmp-face.png. One walk strip and one mouth-open eat close-up (?clip=eat) for variant ${LETTERS[0]} are enough: ${A.scratch}/round${round}-${LETTERS[0]}-walk.png, ${A.scratch}/round${round}-${LETTERS[0]}-close-eat.png.
3. \`pnpm exec tsc --noEmit -p .\` passes; no page errors in the renders.
4. Append what you did and why to ${A.scratch}/builder-notes.md (round ${round} section, short; one line per variant).
Return the images (sheets first), the sheets, each variant's idea, a short summary and known issues.`
    : `## Deliverables this round (a FIX round)
1. Make the changes. Check every view after each significant change, and look at your own renders critically before finishing: floating or detached parts, holes, seams, lumps, broken bands, missing eyes, anything boxy.
2. Render every view (${A.views.join(', ')}) with ?freeze=1 to ${A.scratch}/round${round}-<view>.png; a face close-up at the SAME framing every round (${A.scratch}/round${round}-close-face.png) and the mouth open mid-eat (?clip=eat, ${A.scratch}/round${round}-close-eat.png); close-ups of anything the feedback mentions, as ${A.scratch}/round${round}-close-<what>.png; a 4-frame walk strip of the animated (not frozen) side view, ${A.scratch}/round${round}-walk.png.
3. \`pnpm exec tsc --noEmit -p .\` passes; no page errors in the renders.
4. Append what you did and why to ${A.scratch}/builder-notes.md (round ${round} section, short).
Return the image list (sheets and variants empty), a short summary and known issues.`

  phase('Build')
  const build = await agent(
    `You are the BUILDER in a builder/verifier loop making a new procedural 3D piñata animal for a React Three Fiber prototype of a Viva Piñata–style garden game. A separate verifier judges ONLY your images, so what the renders show is what counts.
${SETUP}${BRIEF}${feedback}

${deliverables}`,
    { label: `build r${round}${kind === 'variants' ? ' variants' : ''}`, phase: 'Build', schema: BUILD_SCHEMA, agentType: 'general-purpose' },
  )
  if (!build) break

  const before = beforeImages(last)
  const task = kind === 'variants'
    ? `This is a VARIANT round. Compare the variants side by side (the cmp sheets), score each, and recommend one as winner — say in variantNotes what is worth grafting from the others. Score, views and mustFix are about the winner.
The variants and their ideas (claims — check them against the images): ${build.variants.map((v) => `${v.variant}: ${v.idea}`).join('; ')}`
    : `This is a FIX round: judge the animal as it is now. winner and variantNotes stay empty.`

  phase('Verify')
  const verify = await agent(
    `You are the VERIFIER in a builder/verifier loop, like an art director on a game team. Judge a procedural 3D piñata animal from IMAGES ONLY. Do not read, search or run any code, and don't open any file except the images listed here — your judgment must rest only on what is visible.
${BRIEF}
## Images to judge (open every one with the Read tool)
${build.images.map((p) => '- ' + p).join('\n')}
${before.length ? `\n## BEFORE: the previous round${last && last.verify.winner ? ` (its winner, ${last.verify.winner})` : ''} — open the matching views and compare like with like\n${before.map((p) => '- ' + p).join('\n')}\nSay whether this round is better, the same or worse (vsPrevious), and list concretely anything that got worse (regressions).\n` : '\nNo BEFORE images this round: vsPrevious is n/a.\n'}
For reference (open a couple — approved siblings and real-animal photos): ${(A.refs ?? []).join(', ')}.

The builder's own summary (claims — verify them against the images, don't trust them): ${build.summary}
Builder's known issues: ${build.knownIssues.join('; ') || 'none listed'}

${task}
${CALIBRATION}`,
    { label: `verify r${round}`, phase: 'Verify', schema: VERIFY_SCHEMA, agentType: 'general-purpose' },
  )
  if (!verify) break
  history.push({ round, kind, build, verify })
  scores.push(verify.score)
  const blockers = verify.mustFix.filter((m) => m.kind === 'blocker').length
  log(`round ${round} (${kind}${verify.winner ? `, winner ${verify.winner}` : ''}): ${verify.score}/10 (vs before: ${verify.vsPrevious}), ${blockers} blocker(s), next: ${verify.next}`)

  if (kind === 'variants') {
    // a variant round never ends the run: either the user picks, or the next (fix) round collapses to the winner
    // ('first': this run's first variant round, also when a revision starts from a seed, unless the user already
    // picked in these args)
    const firstVariants = !history.slice(0, -1).some((h) => h.kind === 'variants')
    if (USER_PICK === 'always' || (USER_PICK === 'first' && firstVariants && !A.pick)) stop = 'user-pick'
  } else if (verify.score >= TARGET && blockers === 0) stop = 'approved'
  else if (scores.length >= 3 && Math.max(...scores.slice(-2)) < Math.max(...scores.slice(0, -2)) + 0.5) stop = 'plateau'
}

const rounds = history.filter((h) => h.build)
const lastRound = rounds[rounds.length - 1]
if (stop === 'user-pick') {
  log(`paused after round ${lastRound.round} for the user to pick a variant (the verifier recommends ${lastRound.verify.winner})`)
  return {
    paused: true,
    round: lastRound.round,
    sheets: lastRound.build.sheets,
    variants: lastRound.build.variants,
    verify: lastRound.verify,
    scores,
    // relaunch with { ...args, ...resumeArgs, pick: { variant, notes } } once the user has picked
    resumeArgs: { seed: lastRound.verify, before: lastRound.build.images, scores: scores.slice(0, -1), startRound: lastRound.round + 1 },
    rounds,
  }
}
if (lastRound && lastRound.kind === 'variants') log(`ended on a variant round: collapse to ${lastRound.verify.winner} by hand`)
log(stop === 'approved' ? `approved at ${scores[scores.length - 1]}/10` : stop === 'plateau' ? `stopped on a plateau: ${scores.join(' → ')}` : `stopped after ${rounds.length} rounds: ${scores.join(' → ')}`)
return { approved: stop === 'approved', stop: stop ?? 'rounds', scores, rounds }
