# Performance review: piñata prototype and site

_2026-10-15. This review merges 185 findings from 21 research areas, all checked against the code, plus runtime measurements. Where a check corrected a claim, the corrected figure is used. Line numbers refer to the `prototype/pinata-animals` working tree as of today. Several of the cited files have uncommitted edits from other sessions; see [Coordination](#coordination)._

**Progress is tracked on the GitHub project [Piñata performance](https://github.com/users/gggfox/projects/5)** (private).

Terms: a **finding** is one researcher's verified claim (the `area/id` codes quoted under each heading; all 185 are in `perf-review-2026-10-15/findings-index.txt`); an **item** is a merged entry in this report, and each item has one issue on the project; a **phase** is a step in the [order of work](#order-of-work).

Decisions taken on 2026-10-15, after the review:
- The production site ships **without** the `/prototype` pages (change (a) of [the home bundle item](#keep-prototypes-out-of-the-production-home-bundle)); they stay on the dev servers and can come back later behind a separate build.
- The R3F upgrade restarts the shared dev servers as soon as it lands; no scheduling needed.
- Sun stepping goes ahead on the thresholds below; the user checks golden hour (`?time=18` near Horno 3) before it merges.
- The far piñata levels go ahead with the user's sign-off on forced-level side-by-sides at 10/15/30/45 m; the conejo's own near model is re-simplified in the same round (keeping the lip lock and the ω mouth).

## Summary

The five biggest levers:

1. **Park load time goes mostly to two loops that don't change what you see.**
   - `footprintOf` tests every 1 m cell against every ground part. That costs 5.5–9 s of main thread per load.
   - Every near build re-runs the dev blueprint validator, `checkBlueprint`. That costs about 1.0–1.5 s, in single tasks of up to 0.57 s.
   - In dev, StrictMode runs all the landmark placement twice.

   Fixing all three changes no pixel and takes desktop dev time to first frame from about 14 s to about 5 s.
2. **Memory grows for the whole session.**
   - React Three Fiber 9.8.0 has a portal leak that keeps every spawned piñata alive: the heap grows 3.85 MB/min.
   - Dropped landmark near versions and interiors never free their canvas textures: GPU textures grow 72 MB/min on a desktop tour and 95 MB/min on the phone path.
   - Each landmark keeps a 2048² intro paper map that the park never draws: 272 MB resident, and about 1.9 GB of canvases allocated per load.

   On the phone path the memory ledger passes 1.5 GB within minutes of heavy touring. Every fix here is effort S.
3. **Shader compiles cause the freezes.**
   - The night patch arrives after a material's first compile, so every lit program compiles twice.
   - Near versions are shown before their programs exist.
   - Each building's interior cut compiles its own set of programs.

   The result is 0.5–2.4 s frames while walking or flying, and 20–30 s of compiling on a cold cache. The fix order: patch first, then `compileAsync` before showing, then one shared cut program.
4. **Per-frame GPU has cheap wins that keep every chosen look.**
   - Backdrop blur on the HUD panels forces Chrome to composite the whole frame itself: removing it saves 2.4 ms per frame on desktop.
   - Six zero-intensity point lights run a full lighting calculation on every pixel: gating them saves 2–4 ms.
   - The ground still shades near paper where it has already faded to its far colour: skipping that saves 6–15 ms in the fly-over.
   - With the game clock running, the shadow map redraws 16–17 times a second while standing still. Stepping the sun brings that to about 2–5.
5. **Triangles and the production page.**
   - Lighter far versions of the piñatas are still the biggest content item. They would take the peak from about 210k piñata triangles to about 80–100k, which brings the park under 300k. They first need the shared-geometry dispose fix.
   - Separately, the live home page downloads 849 KB of JavaScript before it hydrates, mostly prototype route definitions plus three.js. Only about 135 KB of that is the home page itself.

## Top items

| # | Item | Impact | Effort | Visual risk | Area | Key files |
|---|---|---|---|---|---|---|
| 1 | [Skip `checkBlueprint` in the park's builds](#skip-checkblueprint-in-the-parks-builds) | −1.0–1.5 s of long tasks; near builds 2–10× shorter | S | none | load | `edificios/kit/check.ts:576-585`, `accesos/variants/l.ts:57`, `Landmark.tsx:152-169,322-345` |
| 2 | [Test footprints per shape](#test-footprints-per-shape) | −5.5–8.5 s main thread per park load; identical masks | S | none | load | `edificios/landmarks.ts:318-370`, `parque/load.ts:94-95` |
| 3 | [Build the intro paper map lazily](#build-the-intro-paper-map-lazily) | −272 MB resident canvases; −1.9 GB allocated per load; −0.1–0.4 s | S | none | memory | `edificios/fx/patch.ts:175-176,209`, `fx/map.ts:88-166` |
| 4 | [Upgrade R3F to 9.8.2 (portal leak)](#upgrade-r3f-to-982-portal-leak) | heap slope −3.8 MB/min; ~135 MB after 32 min | S | none | memory | `package.json:23` |
| 5 | [Dispose landmark textures on drop](#dispose-landmark-textures-on-drop) | stops +72 MB/min (desktop) and +95 MB/min (phone) of GPU textures | S | none | memory | `Landmark.tsx:170-178,253-261` |
| 6 | [Keep prototypes out of the production home bundle](#keep-prototypes-out-of-the-production-home-bundle) | JavaScript before hydration: 849 → ~135 KB; 98 → ~8 requests | S | none | site | `vite.config.ts:20-24`, `Dockerfile` |
| 7 | [Put the Leafos import behind a dev-only glob](#put-the-leafos-import-behind-a-dev-only-glob) | prevents a failed deploy on the first merge that includes Leafos | S | none | deploy | `gente/leafos/leafos.ts:17`, `leafos/paint.ts:4-7` |
| 8 | [Abort the stale StrictMode load](#abort-the-stale-strictmode-load-dev) | dev load about half (~−5 s now) | S | none | dev | `parque/load.ts:274-317` |
| 9 | [Remove `backdrop-filter` from every prototype panel](#remove-backdrop-filter-from-every-prototype-panel) | −2.4 ms GPU per frame desktop walking (−5 with fauna) | S | low | GPU | `Park.module.css:22,117`, `ProtoNav.module.css:19`, `AnimPanel.module.css:17` |
| 10 | [Patch night materials before their first compile](#patch-night-materials-before-their-first-compile) | −29–38 duplicate programs at load (~5.5 s cold); no unlit flash at night | S | none | compile | `night/NocheFrame.tsx:13-20`, `night/material.ts:140-184` |
| 11 | [Compile near versions before showing them; one cut program](#compile-near-versions-before-showing-them-one-cut-program) | removes 0.5–2.4 s freezes; ~50–70 fewer compiles per tour | S | none | compile | `Landmark.tsx:240-252,370`, `interior/cut.ts:53-69` |
| 12 | [Step the sun for shadows](#step-the-sun-for-shadows) | 16–17 → ~2–5 shadow redraws/s in game mode; no more frames over 120 calls from this | S | low | GPU | `cielo/Cielo.tsx:136-146`, `jardin/quality.tsx:62-79` |
| 13 | [Gate the pool point lights](#gate-the-pool-point-lights) | −2 to −4 ms GPU (desktop, 2560×1600), day and night | S | none | GPU | `night/LightPool.tsx:59-65`, three `lights_fragment_begin` |
| 14 | [Ground: skip faded near paper; cheaper Briznas](#ground-skip-faded-near-paper-cheaper-briznas) | fly-over −6 to −15 ms, mid-height −4 to −8, walk −1.4 to −2.7 | S | none | GPU | `jardin/leafGround.ts:81-105,338-365`, `parque/groundMaterial.ts:297-331` |
| 15 | [Restore the render target before awaiting the impostor compile](#restore-the-render-target-before-awaiting-the-impostor-compile) | −~45 duplicate programs; −0.75 s stall ~30 s after load | S | none | compile | `parque/impostors.ts:423-427` |
| 16 | [Skip dormant zone walkers](#skip-dormant-zone-walkers) | −0.6–0.9 ms per frame once zones are woken | S | none | CPU | `edificios/walk/Walk.tsx:150-164` |
| 17 | [Cull the garden plot in the park](#cull-the-garden-plot-in-the-park) | −9 to −19 calls and ≥17.8k triangles off-screen; −9 calls per shadow redraw | S | none | GPU | `jardin/pieces.tsx:36-44`, `jardin/crops.tsx:22-29` |
| 18 | [Make the perf panel tell the truth](#make-the-perf-panel-tell-the-truth) | trees row 449–750k → the real ~155–163k; hidden passes, MB and GPU/CPU ms shown | S | none | tooling | `jardin/perf.tsx:39-92,147-151` |
| 19 | [Show the loading line before route imports](#show-the-loading-line-before-route-imports) | blank page on Wi-Fi: 5–10 s → ~0.3–1 s | S | none | load | `routes/prototype.parque.tsx:28,49` |
| 20 | [Proxy tap targets for piñatas](#proxy-tap-targets-for-piñatas) | each tap through a piñata: tens of ms (up to ~240) → <0.1 ms | S | none | CPU | `fauna/Fauna.tsx:156`, `jardin/Dweller.tsx:171` |
| 21 | [Pause the home 3D scenes off-screen](#pause-the-home-3d-scenes-off-screen) | −6–13% of a CPU core once scrolled away; phones stop drawing 176k triangles per frame for a 150 px header | S | none | site | `three/NameScene.tsx:8`, `three/DeckScene.tsx:239` |
| 22 | [Lighter far piñatas](#lighter-far-piñatas) | peak piñata triangles ~210k → ~80–100k; park peak under 300k | L | medium | GPU | `paper/simplify.ts`, `paper/bake.ts`, `fauna/Fauna.tsx`, `jardin/Dweller.tsx` |
| 23 | [Bake worker imports only its own builder](#bake-worker-imports-only-its-own-builder) | −1.9–2.9 s CPU per bake job; one broken builder no longer blanks every model | S→M | none | dev | `scripts/pinata-bake-worker.mjs:23-26`, `scripts/pinata-bake-plugin.ts:66-95` |
| 24 | [`within()` takes the smaller bound](#within-takes-the-smaller-bound) | gardener mandil cold bake 38 s → ~2–3 s | S | low | dev | `humano/body.ts:86-88` |

## Quick wins

These are effort S with medium or higher impact. Most change no pixel.

- **Load:** #1 checkBlueprint, #2 footprints, #3 paper map, #8 StrictMode abort, #15 impostor render target, #19 loading line, [ground-map shortcuts](#ground-map-shortcuts).
- **Memory:** #4 R3F 9.8.2, #5 texture disposal.
- **Compile:** #10 night patch first, #11 compile near versions before showing them, plus one shared cut program.
- **GPU:** #9 blur, #12 sun step, #13 pool lights, #14 ground, #17 plot culling, [instanced interior spot markers](#instanced-interior-spot-markers).
- **CPU:** #16 dormant walkers, #20 tap proxies.
- **Site and deploy:** #6 home bundle, #7 Leafos, #21 home off-screen pause.
- **Tooling and dev loop:** #18 perf panel, #23 bake worker, #24 `within()`, [shoot settle signal](#shoot-settle-signal), [shoot slots for every Chrome launcher](#shoot-slots-for-every-chrome-launcher), [layer-1 landmark gate](#layer-1-landmark-gate-node), [animal gate in the builder loop](#animal-gate-in-the-builder-loop), [lean builder agent type](#lean-builder-agent-type).

A trivial one with low impact that is still worth a minute: `<Canvas shadows="percentage">` ([below](#bare-canvas-shadows-forces-hidden-redraws)).

---

## GPU, draw calls and shadows

### Remove `backdrop-filter` from every prototype panel
`gap-compositor-dom-overlays/hud-backdrop-blur-breaks-ca-delegation`, `gap-compositor-dom-overlays/protonav-tab-blur-on-every-prototype-page`

- **Now:** these panels use `backdrop-filter: blur(6–8px)` over a canvas that changes every frame:
  - `.hud` and `.day` (`parque/Park.module.css:22,117`);
  - the perf panel, open by default (`jardin/Perf.module.css:13`);
  - the fauna panel (`fauna/Fauna.module.css:15`);
  - the garden bar (`jardin/Jardin.module.css:23,68`);
  - the ProtoNav tab on every `/prototype` page (`nav/ProtoNav.module.css:19`);
  - the animal panel (`paper/AnimPanel.module.css:17`, imported by ~99 files);
  - the Stress, Edificios, Arboles and Zoo panels.

  A single blurred element is enough for Chrome to stop handing the canvas to CoreAnimation (CALayerResult bucket 19 on ~98% of frames). Chrome then composites the full 2560×1600 frame itself, every frame.
- **Change:**
  - Delete every blur and raise the background alpha: paper panels `rgb(255 248 238 / .94)`, dark panels `rgb(20 16 14 / .93)`, nav tab `rgb(26 10 31 / .88)`.
  - Do all of them in one go: the fallback is all-or-nothing.
  - Add a vitest that fails on `backdrop-filter` in `src/pinata/prototype/**/*.css`.
- **Gain:**
  - Desktop walking: 5.5 → 3.1 ms GPU per frame (with `?fauna=1`: 7.4 → 2.1).
  - About 1 ms per frame less GPU-process CPU, and 0.25–0.45 ms per frame less in Chrome's compositor (Viz).
  - Phone emulation: −1.0 to −1.3 ms GPU per frame.
  - The stress benchmark then measures the same path the game uses.
- **Measure:** reload `chrome://histograms/Compositing.Renderer.CALayerResult`; it should read almost all bucket 0. Script: `perf-review-2026-10-15/gap-compositor-dom-overlays/ab2.mjs`. On the iPhone, use the Safari protocol in [Measured](#measured). WebKit blurs in the system compositor (backboardd), so Safari's own timeline lanes won't show the cost.
- **Caveats:**
  - The panels are already 0.82–0.93 opaque, so the visible change is small.
  - There is no recorded decision by the user to keep frosted panels.
  - `nav/` is another session's untracked work: put the tab edit into that work.
  - `Perf.module.css` and `Jardin.module.css` are shared with the jardín and the vestidor.

### Step the sun for shadows
`scene-drawcalls-shadows/shadow-redraws-follow-sun`, `frame-cpu/shadow-redraws-on-sun-drift`, `trees-flora/clock-driven-shadow-redraws`, `night-lighting/shadow-redraw-while-clock-runs`

- **Now:**
  - Cielo places the key light from `s.lightDir` every frame (`cielo/Cielo.tsx:141`).
  - `ShadowMap` marks the map dirty on any exact `matrixWorld` change (`jardin/quality.tsx:64`), capped at 20 redraws/s (`:76`).
  - With `?fauna=1` the clock runs (`parque/faunaGame.tsx:215`; a 1440 s day means the sun moves 0.25°/s), so the map redraws 15–17.4 times a second while standing still.
  - Each redraw adds 19–31 calls and 67–93k triangles. At a dense grove, the 96 tree shadow copies make it +574k (874k-triangle frames).
  - About 28% of frames go over 120 calls.
  - This only happens by day: the moon's direction is fixed. `?bench=1` never runs the clock, so the bench doesn't see it.
- **Change:**
  - In Cielo, keep an "applied" direction. Copy `s.lightDir` into it only when:
    - the angle exceeds a threshold;
    - the light swaps between sun and moon;
    - or the hours jump (`DayClock.set`).
  - Colour and intensity stay continuous.
  - Scale the threshold with elevation: 0.15° above ~20° elevation, ≤0.05° below that, or no stepping below ~12°, where `sun.tsx:56` already brings painted shadows to full.
  - Keep the 20/s cadence during the `dusk()` and `dawn()` tweens.
  - Do **not** throttle inside `ShadowMap`. `sunShadows.tsx:103` updates the shadow matrix every frame, so shadows would slide and then snap.
- **Gain:**
  - About 1.7–5 redraws/s instead of 16–17, which is about 400 fewer shadow calls a second and about 1.4M fewer shadow triangles a second (6.5M/s at groves).
  - On desktop, each avoided redraw frame saves 0.2–0.9 ms GPU and 0.2–0.4 ms CPU. Phones pay several times that.
- **Measure:** the perf panel's "shadow map redraws/s" at `/prototype/parque?fauna=1`, standing still at noon; `perf-review-2026-10-15/frame-cpu/profile8.mjs`.
- **Caveats:** long golden-hour shadow tips will step, and the user watches for shimmer. Check `?time=18` near Horno 3 with the user. The painted building shadows already step at 0.15° (`sunShadows.tsx:27`).

### Cull the garden plot in the park
`scene-drawcalls-shadows/garden-plot-never-culled`, `garden/park-plot-never-frustum-culled`

- **Now:** `instanced()` sets `frustumCulled = false` (`jardin/pieces.tsx:41`, `jardin/crops.tsx:26`), and PlotView is always mounted at the origin (`parque/plot.tsx:124-125`, `Park.tsx:352`). The preset garden therefore costs 9 calls and 17.8k triangles in the main pass from 500 m away, and the same again in every shadow redraw. With fauna it is 12 calls and 21.4k.
- **Change:** give every plot InstancedMesh a fixed `boundingSphere = new Sphere(new Vector3(0, 1.5, 0), 16)` and leave `frustumCulled` on.
- **Gain:**
  - Whenever the plot is off-screen: −9 calls (preset) to −19 (fully sown) and ≥17.8k fewer triangles. By Horno 3 that is 14% of the calls.
  - −9 calls per shadow redraw.
- **Measure:** perf panel calls by Horno 3; `perf-review-2026-10-15/garden/park.mjs`.
- **Caveat:** keep the empty crop meshes visible (or prewarm their programs), so the first sowing doesn't compile on that frame.

### Bare `<Canvas shadows>` forces hidden redraws
`garden/r3f-shadows-prop-forces-redraw`

- **Now:** a boolean `shadows` sets `PCFSoftShadowMap`. three r186 resets that to PCF. On every Canvas re-render, R3F's `configure` then sees a type change and sets `needsUpdate` (`Garden.tsx:239`, `Park.tsx:326`, `Arboles.tsx:119`).
  - At rest the jardín does 2 full shadow redraws a second this way, with 39 warnings per 20 s, and `shadowStats` never counts them.
- **Change:** `shadows="percentage"`. That is the type three renders anyway, and DeckScene and Edificios already use it.
- **Gain:** in the jardín, 2 → 0 hidden redraws/s at rest, and none per tile hover in edit mode. In the park, one fewer full shadow pass per Park re-render. No look change.

### Ground: skip faded near paper; cheaper Briznas
`ground-water-shaders/far-ground-skips-near-paper`, `ground-water-shaders/briznas-blade-early-out`

- **Now:**
  - leafGround computes `fade = smoothstep(22, 70, d)` (`jardin/leafGround.ts:338`). It still runs the Briznas pattern (18 blades with noise and trig, `:81-105`), the walls, soil and sand (`:345-363`) on every pixel.
  - groundMaterial runs `parkShaded`, edges, paths and roads (`parque/groundMaterial.ts:297-331`).
  - All of that is thrown away where `fade == 1`.
  - Briznas also computes each blade's flow noise and trig before deciding to reject it.
- **Change:**
  - (a) Wrap the near work in `if (fade < 1.0)` in both patches. Keep the anchor strings that groundMaterial swaps on, and the cover factors that the far colour uses. The output is pixel-identical.
  - (b) Briznas: cache the flow-noise lattice corners once per pixel, and reject a blade by distance and `h <= best` before its noise and trig. This is exact: a CPU port over 400k points gave 0 differences.
  - Ship (b) together with (a). On its own, the early rejection costs 0.7–1.4 ms on far pixels through divergence.
- **Gain (2560×1600, M3 Max, paired A/B):** fly-over −6 to −15 ms, mid-height −4 to −8 ms, walk view −1.4 to −2.7 ms (that part from (b)). Phones draw Flecos, gain less, and need measuring on the device.
- **Measure:** the `?bench=1` fly-over leg; `perf-review-2026-10-15/ground-water-shaders/measure5.mjs`.

### Gate the pool point lights
`ground-water-shaders/pool-lights-cost-by-day`, `night-lighting/pool-lights-every-fragment`

- **Now:**
  - On desktop, 6 point lights stay mounted all the time so the light count never changes and nothing recompiles at dusk (`night/LightPool.tsx:59-65`, `Park.tsx:348`). Unused slots sit at intensity 0.
  - three r186's point-light loop (`lights_fragment_begin.glsl.js:81-105`) still runs the full lighting calculation (`getPointLightInfo` plus GGX in `RE_Direct`) for all 6 lights on every Standard, Lambert and Phong pixel, noon included.
- **Change (option A):** before anything compiles (for example at the top of `night/material.ts`), patch `THREE.ShaderChunk.lights_fragment_begin` in the point-light block only, to `if ( directLight.visible ) RE_Direct( … )`.
  - This is exact: `visible` is false at intensity 0 and beyond the 10 m cutoff.
  - An outer `uNochePoolOn` uniform gate is optional.
  - groundMaterial's `keyLight()` and sunShade's `keyLoop()` anchor on the directional block, so they keep working.
  - The light count stays 6, so there are still no recompiles at dusk.
- **Gain:** −2 to −4 ms GPU at 2560×1600 by day (−1.6 to −3.9 depending on view; about 13% of a busy frame). At night the saving holds for every pixel more than 10 m from a pooled lamp. Desktop only.
- **Measure:** the GPU timer at `?time=12` and `?time=22`, interleaved A/B. Screenshots by a lamp at 22:00 must be identical.
- **Caveats:**
  - One rig at 1280×800 and dpr 1 measured no difference (3.34 vs 3.41 ms). The cost scales with pixels, so confirm on the user's rig.
  - Option B (an analytic pool with no PointLights) loses the lamps' glints on water (roughness 0.18). It needs the user's OK; don't start there.

### Draw the ground after other opaque objects
`ground-water-shaders/draw-ground-after-occluders`

- **Now:** three sorts opaque objects by renderOrder, then by material id. The 4 ground meshes draw 1st to 4th of 82, so nothing in front of them gets a chance to hide them first.
- **Change:** set `renderOrder = 1` on:
  - the terrain InstancedMeshes (`parque/terrain.tsx:55-60`);
  - the Collar (`:157`);
  - the plot field (`parque/plot.tsx:110-119`);
  - the jardín's skirt and field (`Garden.tsx:251,260`).
- **Gain:** fly-over and mid-height −3.5 to −6.5 ms; the walk view gets slightly worse. A separate A/B by Horno 3 found no change. Low priority: measure per view.
- **Caveat:** the ground now wins exact depth ties, so run walk.mjs fly-over shots at road strips and plazas to check for flicker.

### Smaller GPU items

| Item (ids) | Now | Change | Gain · caveat |
|---|---|---|---|
| Painted shadows: cheaper lookups (`ground-water-shaders/painted-shadows-cheaper-lookups`) | Manual 2×2 depth compare with 4 fetches (`sunShade.ts:72-76`); a 12-step crown march on every ground pixel (`groundMaterial.ts:182-203`) | Comparison `DepthTexture` + `sampler2DShadow` (`sunShadows.tsx:36-38`); a coarse "crown in reach" mask | At most −1.2–1.9 ms desktop; the measured bound left out building receivers. Measure on the phone first |
| Park resolution (`ground-water-shaders/park-drag-resolution`, `three-best-practices/park-adaptive-resolution`) | Nothing calls `regress()` (`Park.tsx:326,363,368`); the panel's "drops while the camera moves" (`perf.tsx:147`) is false | Port the jardín's drag-only regress (`Garden.tsx:44-75`). An fps step-down for a hot phone is optional: floor 1.25, behind `?adapt=1`, shown in the panel | Drags shade ~4× fewer pixels. The user rejected blur that lasts while walking (1b2cba5) |
| Jardín idle draws (`frame-cpu/jardin-confetti-idle`, `garden/jardin-idle-draws`) | Confetti uploads 220 matrices every frame (`confetti.tsx:45-62`); the water plane draws with no pond (`Garden.tsx:275-278`); the horizon is 5 meshes (`common.tsx:13-52`) | Hide confetti when nothing is alive; show water only when some vertex is below `WATER`; merge the horizon into 2 meshes with vertex colours | −1 to −6 calls, −0.85 MB/s of uploads. The park has the same water plane |
| Garden instance buffers (`garden/instance-buffers-uploaded-at-full-capacity`) | Every ground flush uploads all 400/2,000 slots (`pieces.tsx:51-62,138-156`); growing pots upload 512 KB per frame, and in the park that lasts 24 real minutes per pot | `addUpdateRange(0, count*16)`; throttle Flowers only on the park's hour clock (keep per-frame growth in the jardín's ×10 time); a `piecesMoved` counter in the ShadowMap stamp | Sculpting 16 → ~1.5 MB/s; park pot growth 30 MB/s → KB |
| Piece and flower triangles (`garden/piece-and-flower-triangles`) | nopal 5.2k and comedero 4.8k triangles at error 0.004 against the arbol's 1.4k (`props.ts:173,203`); hidden buds and heads drawn at scale 0.001 (`pieces.tsx:117-135`) | Error 0.008 (−38%); skip hidden flower instances | Up to 1,200 wasted triangles per pot. Tile seams: verify with close-ups (`simplify.ts:7-10`) |
| Draw-call trims (`scene-drawcalls-shadows/draw-call-trims`) | Skyline is 5 meshes (`skyline.tsx:73-88`); `parque/lights.tsx` is dead code | Delete `lights.tsx`. Skip the skyline merge: it saves 0 to −2 calls, adds +1 facing the empty side, and saves ~0 on a portrait phone | Halos: see [Night](#night) |

### Frame pacing and energy (park and stages)

All of these share two caveats:

- The user reads fps on the perf panel. Any cap must be labelled there (for example "60 · capped" or "idle ½"), and must be bypassed for `?bench=1` and `navigator.webdriver` so benches and agents are unchanged.
- OrbitControls damping runs per frame (`OrbitControls.js:801-804`). A cap changes how long the camera coasts after a drag.

| Item (ids) | Now | Change | Gain · caveat |
|---|---|---|---|
| Vsync divisor cap (`gap-frame-pacing-energy/park-vsync-divisor-cap`) | The park renders every vsync (`Park.tsx:326`): 120 fps on the ProMotion panel | A pacer that renders every n-th vsync with n = floor(hz/60 + 0.1). No time accumulator (gave p95 26.9 ms at 75 Hz). Wake on input | Only on 120 Hz screens: −0.3–0.55 of a core. The user's monitors are 75 Hz today, so nothing changes now |
| Idle 30 fps (`gap-frame-pacing-energy/park-idle-30fps`) | Standing still renders the full rate; the only motion is the gardener's idle sway (0.8% of pixels) | 30 fps after 1.5 s with no input, no camera motion, no clock or tween, not flying, not bench | −20–50% of a core at 75 Hz. A red 30 fps on the panel needs an "idle" label |
| Pause behind menus (`gap-frame-pacing-energy/park-modal-pause`) | Bag, controls and resident sheet dim the park but it keeps running (`Hands.tsx:137-145`) | The user decides whether menus pause the world. Lift `open`/`help` to Park; pause or 15 fps; repaint once on resize | −100% GPU while open. Watch for a blank canvas behind controls that open on a first visit |
| Unfocused window (`gap-frame-pacing-energy/unfocused-window-step-down`) | Full rate when tiled beside the editor | 30 fps while `!document.hasFocus()` | The user watches the park while chatting with Claude: opt-in, labelled |
| Stage pages (`gap-frame-pacing-energy/stage-pages-native-rate`) | 97 canvases, none paced | The same pacer from one module imported by `__root.tsx`, `/prototype` only | Only at 120 Hz. Never apply to the 75 Hz stages: the user judges walk cycles there |

---

## CPU per frame

### Skip dormant zone walkers
`frame-cpu/idle-zone-walkers`, `gap-session-soak/dormant-zone-walkers-tick-every-frame`

- **Now:**
  - Every woken zone keeps a mounted ZoneWalk. Wake is never cleared (`zone.ts:320-323`).
  - Its WalkLayer calls `walker.update` every frame (`edificios/walk/Walk.tsx:150-164`). That is the overlap queries, the character-controller sweep, `stairAt` and a floor raycast, all to move a proxy nobody draws.
  - `ZoneWalk.tsx:64` only pauses the physics step.
  - Each zone also adds 3 window listeners (`Walk.tsx:127-129`).
- **Change:**
  - In WalkLayer's frame, return before the substep loop when `!active && !near`. ZoneWalk already polls `near` (`ZoneWalk.tsx:40-43`).
  - `enter()` re-places the walker and resets its state (`zone.ts:330-341`), so nothing goes stale.
  - Keep `rides.update`: Horno 3's cabins are visible from outside.
  - Register the key listeners only while the zone is active.
- **Gain:** −0.6 to −0.9 ms per frame on desktop in dev, with 19 zones woken (A/B: 0.94 → 0.04 ms), which is 18–30% of the R3F loop. Expect 1.5–3× that on a phone. Also −1.4 MB/s of allocation.
- **Measure:** `Object.values(__zones).reduce((a,q)=>a+(q.zone.ready?q.zone.walker.cost.mean:0),0)` should read ~0 while standing in the open.
- **Caveat:** `Walk.tsx`, `ZoneWalk.tsx`, `walker.ts` and `zone.ts` have uncommitted edits from another session. Build on the working tree.

### Proxy tap targets for piñatas
`three-best-practices/tap-raycast-proxy-colliders`

- **Now:**
  - `onClick` sits on the whole group (`fauna/Fauna.tsx:156`, `jardin/Dweller.tsx:171`).
  - R3F raycasts the full subtree on pointerdown, pointerup and click, so 3 times per tap. three's Raycaster ignores `visible`.
  - `SkinnedMesh.raycast` skins every vertex. Measured in Node: 79 ms per ray for the conejo, 23.5 ms for the venado.
  - Tapping to walk is the phone's main input.
- **Change:**
  - Give each WildView and Dweller one invisible proxy sized from `fauna/hurt.ts` HITBOX × the kind's scale, and move the handler onto it.
  - The proxy's raycast returns early while its parent is hidden.
  - Set `raycast = () => {}` on the model meshes.
- **Gain:** a tap whose ray crosses a piñata drops from tens of ms (up to ~240) to under 0.1 ms.
- **Caveat:** don't size the proxy from `labelAt/2`. It would be bigger than the body and steal ground taps next to a piñata, because `pick()` calls `stopPropagation`.

### Smaller CPU items

| Item (ids) | Now | Change | Gain · caveat |
|---|---|---|---|
| Pause static zone worlds (`frame-cpu/static-zone-worlds-step`) | Each near zone steps its Rapier world every frame (`ZoneWalk.tsx:64`); only Horno 3 has moving parts (`rides.ts:150`) | Pause zones without rides, reading `hasRides` after `onReady` (not before: it would be stale) | −0.3–0.9 ms per frame beside landmarks. Re-run `park-inside.mjs` and the stair tests |
| Hidden piñatas still pose (`frame-cpu/hidden-pinatas-still-pose`) | Culled wilds run pose, `updateMatrixWorld` and eye tests (`Fauna.tsx:116-150`; `GalloStage.tsx:359-393` and the 6 other park species) | `anim.hidden`, set with a looser test than visibility; return after `advance()` | −0.2–0.27 ms per frame with 15 wilds |
| drei `<Html>` labels (`gap-compositor-dom-overlays/fauna-labels-drei-html-per-frame`, `gap-session-soak/dev-html-label-roots-retained`) | 15 label wrappers re-placed every frame, unseen ones included (`Fauna.tsx:163`, `Dweller.tsx:175`); in dev each one leaks a React root (+3.5k listeners/min) | Mount `<Html>` only while it shows something; keep nearer labels on top | −0.08–0.15 ms per frame of renderer work; ends the dev listener growth |
| Day panel text (`frame-cpu/daypanel-layout-every-frame`) | Clock text and slider rewritten every frame (`dayPanel.tsx:32-39`) | Write only on change | Fauna mode only; ~0.1–0.2 ms per frame of layout |
| Stamina ring (`gap-compositor-dom-overlays/stamina-ring-repaints-while-visible`) | `--fill` changes every frame while visible, repainting the conic gradient (`stamina.tsx:24-28`) | Quantise the fill to 1/64 and set it only on change | ~0.15 ms per frame while sprinting. 1/32 shows steps |
| React polling (`frame-cpu/polling-rerenders`, `garden/garden-rerenders-scene-twice-a-second`) | Fixed-timer re-renders: Hands (`Hands.tsx:156-173`), GardenDwellers (`GardenLife.tsx:35-47`), FaunaPanel, PerfPanel (`perf.tsx:104-113`); the jardín re-renders the whole Canvas tree every 500 ms (`Garden.tsx:172-182`) | Redraw on a change key; memoise the scene; perf panel writes through refs | Mostly a dev cost (2–8 ms spikes per render in dev, ~0.1 ms in production). Keep the panel's rows, thresholds and 2 Hz; keep the garden chips live |
| `readGarden` (`garden/readgarden-allocations`, `gap-session-soak/readgarden-twice-a-second`) | 0.9–1.8 MB allocated per call, twice a second (`facts.ts:51-175`, `faunaGame.tsx:282-284`) | Reuse typed arrays; cache the terrain half by `(field.version, plot.version, crops)`; still call `sample()` on every read | −3 MB/s of allocation, about 5% of the park's. Caching the whole Facts object would freeze piñatas on the same 24 spots |

---

## Load time and memory

### Park load (main thread)

#### Skip `checkBlueprint` in the park's builds
`frame-cpu/runtime-blueprint-checks`, `buildings/blueprint-check-in-runtime-build`, `load-memory/check-blueprint-at-runtime`, `measure-runtime/checkblueprint-out-of-runtime`, `three-best-practices/builders-off-main-thread`

- **Now:**
  - All 17 chosen variants start `build()` with `checkBlueprint(PARTS)`. Examples: `accesos/variants/l.ts:57`, `horno3/variants/l.ts:17`, `naveLewis/variants/a.ts:30`, `chimeneas/style/build.ts:11`.
  - Interiors do the same, and `papalote/interior/index.ts:91` even runs it at import time.
  - The kit's cache holds a single entry (`kit/check.ts:576-585`), so landmarks evict each other and every call misses.
  - Each build runs in one `setTimeout` task (`Landmark.tsx:152-169,322-345`).
  - Warm cost: about 1.0–1.3 s for exteriors (accesos 373–571 ms, horno3 168–229, naveLewis 177–213) and ~0.67 s for interiors. Cold and under load it is up to 2.4 s.
  - The check is 85–97% of each near build. On the phone path all 17 near versions build at start to bake impostors, so the phone pays for all of them.
- **Change:**
  - Add a park-only off switch: the park passes `check: false`, while the stage pages and the `i` variants keep checking.
  - Make kit/check's cache a `WeakMap` keyed by the parts array.
  - Add a `node --test` file that runs every exterior and interior check and expects 0 problems, so a shared-kit edit that breaks another landmark is still caught.
  - Don't gate the check on `import.meta.env.DEV`: the user plays the park in dev, so that would change nothing.
- **Gain:** −1.0–1.5 s of long tasks after load on desktop. Near builds become 4–40 ms (accesos ~400–700 → ~10–40 ms). Every near rebuild and every phone bake gets cheaper too.
- **Measure:** the `[landmark X] near: … built in N ms` lines, and long tasks in the first 10 s after load.
- **Caveats:** the pinata-building skill (`SKILL.md:54,89`) and `docs/pinata-buildings.md:149,332` require the check to report 0, so keep it wherever builders look. `kit/check.ts` is a shared kit file: message the other building sessions before editing it, and commit it on its own.

#### Test footprints per shape
`buildings/footprint-raster-per-shape`, `load-memory/footprint-stamp`, `measure-runtime/footprint-bbox-cull`

- **Now:**
  - `footprintOf` (`edificios/landmarks.ts:318-370`) builds a mask over a landmark's whole plan bounds at 1 m cells.
  - For every cell it runs `shapes.some(...)` (`:356`). Each deck or slope test is a `polyDist` over its full outline, with a hypot per edge (`kit/geometry.ts:60-73`).
  - `load.ts:94-95` calls it twice per site (grow 0.5 and 3.5).
  - Node: 7.2–8.2 s over all calls (Nave Lewis 2.1–2.4 s, Cintermex 2.0–2.3 s). Chrome profile: 9.2 s of the 10.2 s `placeLandmarks`, in 1.5–2 s long tasks that freeze the "Cargando… N s" counter.
- **Change:**
  - Loop over shapes instead of cells, and test only the cells inside each shape's own bounds grown by `grow`.
  - Compare squared distances.
  - Optionally fill both grows in one pass.
  - Keep the change inside `landmarks.ts`. `load.ts` has another session's uncommitted `step()` work.
- **Gain:** 7.2 s → 0.4–0.66 s in Node, with identical masks (0 differing cells over 17 landmarks × 2 grows). In the browser, the 1–2 s tasks become 20–65 ms.
- **Measure:** `node scripts/pinata/slot.mjs node node <scratch>/load-memory/footprint.mjs` (old ms, new ms, differing cells), or the `[parque] load: … at N ms` timestamps.

#### Abort the stale StrictMode load (dev)
`buildings/dev-double-park-load`, `load-memory/strictmode-dead-load`, `measure-runtime/park-load-abort-stale-run`

- **Now:**
  - TanStack Start's default client entry wraps the app in StrictMode, so `useLoaded`'s effect mounts, cleans up and mounts again.
  - The cleanup sets `live = false`, but `step()` still resolves (`parque/load.ts:279-283`). The first run therefore places all 17 landmarks too, and stops only before `buildGroundMap` (`:305`).
  - Every `[parque] load:` line appears twice.
- **Change:** make `step()` reject with a sentinel when `!live`, and have the catch ignore it.
- **Gain:** about half of dev load time: ~−5 s today, ~−0.5 s once footprints are fixed. Every page load by the user and every agent script that opens the park benefits.
- **Caveats:**
  - The `step()` mechanism itself is uncommitted work from another session. Apply this on top of that work, or after it lands.
  - Don't add a `src/client.tsx` without StrictMode: it restarts the shared dev servers and changes the production entry.
  - A module-level memo of the load would freeze the loading label, which goes against the "says where it stopped" rule.

#### Build the intro paper map lazily
`buildings/fx-map-gears-not-in-park`, `load-memory/fx-paper-map-unused`, `gap-session-soak/fx-intro-map-canvases-in-park`, `gap-webkit-iphone-ledger/fx-map-canvas-churn`

- **Now:**
  - `Landmark.tsx:194` builds an fx rig for all 17 landmarks at mount.
  - `createFxRig` always calls `mapTexture` and `mapMesh` (`fx/patch.ts:175-176`) and `gearMesh` (`:209`).
  - `mapTexture` keeps a 2048² canvas alive (16.8 MB) and creates 6 more throwaway 2048² canvases per call: masks and tints at `fx/map.ts:155,157,160,164,166`.
  - Only the stage's `FxLayer` (`FxLayer.tsx:41-44,75-76`) ever shows `rig.map` or `rig.gears`. The park leaves intros out (`Landmark.tsx:10`).
  - Live canvas memory peaks at 392–2,010 MB depending on when garbage collection runs.
- **Change:** make `rig.map` and `rig.gears` lazy getters, built on the first intro, with `dispose()` tolerating their absence. The stage and any future "landmark discovered" moment then work unchanged.
- **Gain:** −272 MB of resident canvases on every device. About −1.9 GB of canvas allocation per load. −120–420 ms of main thread at mount. It also removes the garbage-collection-dependent 2–3.3 GB combined peaks that would kill an iPhone tab.
- **Measure:** `perf-review-2026-10-15/load-memory/browser-load.mjs desktop` ("2d canvases … alive after gc"); on the iPhone, Web Inspector → Canvas/Memory.

#### Ground-map shortcuts
`load-memory/ground-map-cheap-fields`, `measure-runtime/groundmap-off-main-thread`

- **Now:**
  - `buildGroundMap` runs as one 1.7–2.9 s task at the 'suelo' step (`parque/load.ts:304-306`).
  - The walk ring runs `polygonSdf` at 1 m over 3.0M cells (`groundMap.ts:588`, 457–533 ms), but the code reads only its sign (`:602`).
  - The height pad loop runs a hypot for all 32 pads at every land corner (`height.ts:48-56`).
- **Change:**
  - Add a scanline-only `polygonInside` for the walk ring: 19–25 ms.
  - Reject each pad on its box grown by its ease, before the hypot: `heightGridBoxed` 871 → 370 ms.
  - Both changes give identical bytes.
  - A Web Worker for the rest is the next step (effort M).
- **Gain:** −0.8 to −1.5 s now. A worker would later take the remaining ~1.3 s off the main thread entirely.

#### Restore the render target before awaiting the impostor compile
`ground-water-shaders/impostor-bake-renders-park-offscreen`

- **Now:** `parque/impostors.ts:423-427` runs `gl.setRenderTarget(scratch); const compiling = gl.compileAsync(scene, cam); await compiling; restore()`. While it awaits, R3F's frames render the whole park into `scratch` (the 1458×1092 atlas): 6 main-scene renders between 29.6 and 30.5 s after load, the first 750 ms. three keys programs by output colour space, so those off-screen renders compile linear variants of every on-screen material: 60 of 139 programs were linear, about 45 of them duplicates (both ground programs, humano-paint ×7, paper-tiles, every landmark kit material). `swatches.ts:127-128` and `edificios/impostor.ts:461-463` already restore before awaiting.
- **Change:** call `restore()` (or `gl.setRenderTarget(was.target)`) right after `gl.compileAsync(scene, cam)` and before `await compiling`. The two bake passes rebind `scratch` and the atlas before each draw (`impostors.ts:442,448`), so nothing else changes.
- **Gain:** about 45 fewer synchronous compiles and a ~0.75 s stall gone (desktop, warm cache; longer cold and on an iPhone) about 30 s after load, plus 6 frozen frames. Program count ~139 → ~95.
- **Measure:** count `gl.info.programs` whose cacheKey contains `,srgb-linear,` after load; wrap `gl.render` to log main-scene renders while `gl.getRenderTarget() !== null` (`perf-review-2026-10-15/measure-runtime/flycompile.mjs` does both). The perf panel's worst frame around the bake.

#### Show the loading line before route imports
`gap-webkit-iphone-ledger/route-loading-line-before-imports`

- **Now:** TanStack lazy-loads the route component, but no route sets `pendingComponent`, and the progress line lives in Park's `Loading` (`Park.tsx:146`), so it renders only after the component chunk and its ~780-module graph arrive. Time to the first "Cargando el parque…": 0.86 s on localhost, 5.25 s at a 10 ms round trip, 7.4–9.6 s at 30 ms. Until then the phone shows only the ☰ menu on an empty page.
- **Change:** in `routes/prototype.parque.tsx` add `pendingMs: 0` and a `pendingComponent`: a ten-line "Cargando el parque… código · N s" paragraph with the same class and seconds counter as Park's `Loading`, importing nothing from three. Same for `/prototype/jardin`. Edit the route files in place (never rename or delete one).
- **Gain:** the loading line appears within ~0.3–1 s on Wi-Fi instead of 5–10 s. Time to first frame is unchanged; this removes the longest blank-looking stretch on the phone.
- **Measure:** `perf-review-2026-10-15/gap-webkit-iphone-ledger/run.mjs X --latency 30 --ffonly` (time of the first "Cargando" step); on the phone, a recording of the first 10 s at `http://<ip>:3004/prototype/parque`.

#### Smaller load items

| Item (ids) | Now | Change | Gain · caveat |
|---|---|---|---|
| Interiors built at 160 m (`scene-drawcalls-shadows/interiors-built-at-160m`) | Built within 160 m of the landmark's origin (`Landmark.tsx:39-41,386`), but shown only within 40 m of a door. Prieto's interior is built on every load from the garden (150 ms) | Trigger on the nearest door: build under ~100 m, drop past ~250 m; use `requestIdleCallback` | −150 ms task at every garden load. Hidden interiors are never drawn or uploaded |
| Zone wake long tasks (`frame-cpu/zone-wake-long-tasks`, `buildings/zone-wake-colliders`, `load-memory/zone-wake-startup`) | Waking at radius + 200 m (`zone.ts:38`) builds all colliders and the solid map in one task (`Walk.tsx:78-100`, `zone.ts:232-305`, `walker.ts:119-154`). At spawn the Arena alone builds 2,701 colliders (206+157 to 326+157 ms), and Rapier (2.24 MB) loads | Compute collider specs and the solid map off the main thread or cache them; create colliders in slices (the ground trimesh is one call); add a neighbour's interior parts only if they fall inside this zone | −40–480 ms stalls per approach. Keep WAKE ≥ 110 m: wild piñatas live up to 110 m away, and a zone that isn't ready walls its whole circle |
| Tree build at load (`trees-flora/prebake-tree-geometry`, `load-memory/tree-build-bake`) | 4 builds of 72–255 ms (0.53–0.77 s) right after the first frame (`treeLevels.ts:836-841`) | Bake the geometry through the dev bake pipeline, with a local fallback | −0.5–0.8 s of hitches. Don't use `useBaked`'s fallback: it imports all ~90 animal builders |
| Static import graph (`load-memory/static-graph-trim`, `measure-runtime/lazy-species-modules`) | The park statically reaches 315 modules; the game layer, `GenteStage` and `BurroStage` are pulled in through `Hands.tsx:17`, `Fauna.tsx:16`, `Portraits.tsx:9`, `GardenLife.tsx:12`, `Dressed.tsx:19`, `common.tsx:7` | Data-only DWELLERS module; `React.lazy` game components with `fallback={null}`; [roomEnv module](#room-env-shared-and-moved-out-of-gentestage) | 315 → ~263 modules. Most heavy species come in through the route tree ([below](#route-tree-imports-in-dev)) |

### Shader compiles

These four items should land in order: the night patch first.

#### Patch night materials before their first compile
`measure-runtime/noche-patch-before-first-compile`, `three-best-practices/noche-patch-before-first-compile`, `night-lighting/noche-patch-after-first-compile`

- **Now:**
  - NocheFrame runs `catchAll(scene)` every 0.5 s (`night/NocheFrame.tsx:13-20`).
  - `withNoche` sets a `-noche` cache key and `needsUpdate` (`night/material.ts:158-162`).
  - Anything that arrives between sweeps (landmark near versions, tree swap materials, piñatas, the gardener) compiles plain first and then compiles again. The existing `compileAsync` precompiles (`trees.tsx:217`, `impostorTrees.tsx:303`, `Landmark.tsx:292`) warm the plain program, which then gets thrown away.
  - At night, a new object is drawn unlit for up to 0.5 s.
  - Measured at load: 29–38 stale plain programs (149–150 programs in total), about 26% of lit-program compiles. On a cold cache that is ~5.5 s of compile.
- **Change:**
  - Run `catchAll` from `scene.onBeforeRender` every frame instead of the 0.5 s timer. The walk costs 0.04–0.06 ms over ~410 objects.
  - Also call `catchAll(group, …)` right before each `compileAsync`.
  - Trees must be caught from their `perf:'trees'` group so they get the moon rim.
- **Gain:** −29 programs at load (A/B: 150 → 121). No double compile when any new variant appears (34–48 ms blocked each, more on an iPhone). The precompiles start to work. No unlit flash at night.
- **Measure:** count `gl.properties.get(m).programs` keys with and without `-noche` per material (`perf-review-2026-10-15/night-lighting/measure5.mjs`).
- **Caveats:**
  - Don't put `withNoche` into `tileMaterial` or the other factories. Trees would lose their rim for good, Portraits would pick up the park's light map, and the night spec chose one catcher (`docs/superpowers/specs/2026-10-11-park-night-lighting-design.md:235-237`).
  - Don't wrap `gl.compile` globally: that would patch bake-only materials, and `forBake`'s undo would strip the patch.

#### Compile near versions before showing them; one cut program
`scene-drawcalls-shadows/near-version-compile-stall`, `measure-runtime/near-version-compileasync`, `three-best-practices/precompile-stagger-share-landmark-programs`, `buildings/shared-cut-programs-prewarm`, `measure-runtime/landmark-program-variants`

- **Now:**
  - A near version is patched and marked ready in one layout effect (`Landmark.tsx:240-251`). The ready gate (`:370`) shows it, and its programs compile synchronously on the first visible frame. Only the impostor is precompiled (`:291-293`).
  - `addCuts` writes each building's door and room counts into the shader source: `uCutA[${n}]`, the loop bounds, and the key `|cut-${doors}-${n}` (`interior/cut.ts:53-57,65-69`). That forks every near material per building (8 keys seen, e.g. `cut-7-12`, `cut-2-27`).
  - Warm cache: 0.45–1.8 s frames walking and flying. Cold cache: 8 stalls totalling 7.6 s in a 15 s fly. Cut-carrying programs account for ~6.5 s of the 10.8 s cold landmark-fx group.
- **Change:**
  - After patching, including the night patch, call `gl.compileAsync(nearGroup, camera, scene)` and only then `setPatched(near)`. three r186's `compile()` walks invisible objects.
  - Do the same for `ParkInterior` and the plaza lamp meshes.
  - Make the cut data uniforms: a fixed `MAX_CUTS ≥ 27` (the largest interior today is `cut-2-27`), with int uniforms for the counts, loops that break at the count, a precomputed box yaw, and one key `|cut`.
  - Warn when an interior exceeds `MAX_CUTS`.
  - Role ids and the near/far bit don't fork programs: leave them.
- **Gain:** no compile on the fade frame (verified: a cold walking tour lost its 230 ms compile frames). About 50–70 fewer programs per tour. The first approach to a landmark after the first one becomes compile-free.
- **Measure:** `perf-review-2026-10-15/measure-runtime/flycompile.mjs` (no stall over 50 ms with `|lod-near` keys); `gl.info.programs.length` after visiting all 8 interiors.
- **Caveat:** spawning inside an interior with a cold cache can show the far version for up to ~2 s. Either show it at once when the gardener is already inside, or keep the loading line up.

#### Compile behind the loading line
`measure-runtime/compile-behind-loading-screen`

- **Now:** the loading line gives way to the canvas as soon as `useLoaded()` resolves (`Park.tsx:139-143`). The first frame then compiles everything synchronously on a visible, frozen canvas:
  - 2.6 s on a warm desktop;
  - 4.5 s cold;
  - one 10.8 s task in phone emulation;
  - a 4.5 s first frame in the jardín.
- **Change:**
  - Keep the line ("compilando…") up until `catchAll` has run, `await gl.compileAsync(scene, camera)` has resolved, and one shadow pass has rendered.
  - Add a deadline.
  - Use a render takeover, not `frameloop='never'`: that would stop the landmark builds and NocheFrame.
  - Do the same in Garden.
- **Gain:** A/B on the park: 12.1 s synchronous became 2.25 s wall time with 0.14 s blocked, plus a 3.8 s first frame for the shadow and depth programs that `compileAsync` doesn't cover. That last part is why the warm shadow pass is in the gate.
- **Caveat:** `Park.tsx` has another session's uncommitted edits.

#### Piñata and portrait precompile
`pinata-models/precompile-pinata-shaders`, `garden/visitor-first-appearance-hitch`, `three-best-practices/portrait-studio-light-variant`

- **Now:**
  - Piñata programs compile on a species' first visible frame.
  - Portraits render each new card in a studio scene with different lights, no fog and a linear output (`parque/Portraits.tsx:31-36,61`), so every catchable kind compiles a portrait-only set.
  - Programs are shared per key per session. Garden arrivals measured 9–39 ms on a quiet machine. Portraits fit the documented ~674 ms worst frame around a catch.
- **Change:**
  - Run `compileAsync` on a model's subtree as soon as it mounts while it is still far or hidden (wilds are already mounted hidden), after `catchAll`.
  - In `Sitting`, `await gl.compileAsync(scene, camera)` before `gl.render`.
  - Don't make the studio key light cast shadows: the portrait render would clear the park's pending shadow `needsUpdate`.
- **Gain:** −0.1–0.5 s per first appearance of a kind; −0.3–0.7 s per first portrait of a kind.

### Session memory and leaks

#### Upgrade R3F to 9.8.2 (portal leak)
`gap-session-soak/r3f-portal-leak-retains-every-pinata`

- **Now:**
  - R3F 9.8.0's Portal subscribes in a `useMemo` and never unsubscribes (`events-803f4abc.esm.js:17296-17298`).
  - Each mutation of the root store keeps one more state snapshot per portal.
  - Every piñata mounts portals (eyes, and portraits).
  - Measured:
    - 127 spawns → 127 retained SkinnedMeshes;
    - 134.8 MB of heap reachable only through `onMutate` at 32 min;
    - heap after GC 163.5 → 312.6 MB at +3.85 MB/min;
    - minor GC 41 → 307 ms per 12 s;
    - root mutations come from Park re-rendering the Canvas, about 6.5 a minute.
- **Change:** upgrade to `@react-three/fiber` 9.8.2, which fixes the portal leak (PR #4030). It was released today, so pin the exact version, or apply a `pnpm patch` to 9.8.0 that subscribes in a layout effect and returns the unsubscribe.
- **Gain:** the heap slope goes to about 0. GC returns to its early-session cost.
- **Measure:** `perf-review-2026-10-15/gap-session-soak/soak.mjs` (heap-after-GC slope, onMutate group); `exp.mjs` (SkinnedMesh count flat across churn).
- **Caveats:**
  - **Keep the `dpr` prop** at `Park.tsx:326`. Without it R3F's default `[1,2]` overrides `Resolution` on every re-render, and the phone draws at 2 instead of 1.5 (1.78× the pixels).
  - The upgrade changes `node_modules`, so the shared dev servers need a restart. The user or the main session has to schedule that.

#### Dispose landmark textures on drop
`scene-drawcalls-shadows/landmark-texture-leak`, `buildings/dispose-maps-on-drop`, `load-memory/lettering-textures-leak`

- **Now:**
  - Both cleanups, the interior at `Landmark.tsx:170-178` and the near version at `:253-261`, dispose only geometry and materials. three's `Material.dispose()` leaves `map` alone.
  - Every rebuild makes fresh CanvasTextures: signs (`kit/sign.ts:74`), interior atlases (Arena 2048×4096, Nave Lewis 2048×5865), and prints.
  - `patched` is never cleared on a drop, so React state also keeps the dropped near version.
  - Soak: GPU textures 399 → 3,292 MB over 44.6 min (+72 MB/min), with 982 textures (3.17 GB) referenced by no scene material. On the phone path: 684 → 2,405 MB in 22 min.
- **Change:**
  - Add a `disposeMaterial(m)` helper that disposes every texture-valued property and uniform. Use it in both cleanups and in the stage's (`Edificios.tsx:91,141`).
  - Call `setPatched(null)` on drop.
  - Release canvases after upload only once [context restore](#rebuild-gpu-state-after-a-context-loss) can rebuild them.
- **Gain:** GPU textures stay flat across near/far cycles. This is the largest single term in the phone-path memory growth.
- **Measure:** `perf-review-2026-10-15/scene-drawcalls-shadows/measure4.mjs` (`gl.info.memory.textures` over cycles); soak `ledger.textures`.

#### Smaller memory items

| Item (ids) | Now | Change | Gain · caveat |
|---|---|---|---|
| Rebuild churn (`gap-session-soak/landmark-near-interior-rebuild-churn`) | 497 near and 288 interior rebuilds an hour on a tour (`Landmark.tsx:357-367,385-390`); 72 s of main thread per 44 min; 2,082 of 2,186 program links were relinks of identical sources | A size-capped cache of built versions (40 MB desktop, 20 MB phone): on drop, dispose GPU buffers but keep the materials and maps until evicted. Widen the interior drop to ~600 m. Key the cache by variant module, so an edited building isn't served stale | −1.6–1.8 s of main thread per minute of touring; ~60% fewer relinks. Coordinate with the texture fix: kept materials keep their maps |
| Zones never sleep (`scene-drawcalls-shadows/zones-never-sleep`) | 4 → 23 Rapier worlds after one tour; WASM 44 → 79 MB, which never shrinks (`zone.ts:316-323`) | Sleep past radius + WAKE + ~150 m; keep `solids` so piñatas walk around sleeping zones | Bounds the WASM high-water mark (4–10 zones stay awake at the garden). Horno 3's cabins disappear while asleep; waking again costs up to 480 ms |
| Flap InstancedMesh never disposed (`gap-session-soak/flap-instancedmesh-never-disposed`) | Rig dispose loops (`ConejoStage.tsx:322-325` and 6 siblings) never call `m.dispose()` on flap meshes | A shared `disposeRiggedFlaps(meshes)` next to `riggedFlaps` (`flaps.ts:278`) | ~2,000 GL buffer handles an hour on a tour; GC eventually frees most of them |
| Flowers remount leak (`garden/flowers-remount-leak`) | Each `<Flowers>` mount builds 4 meshes with 2,000 slots each (512 KB) and never disposes them (`pieces.tsx:138-164,186`) | Build once in Pieces; always mount, with count 0 when there are no pots | −0.55 MB per cycle of removing all pots and replanting |

### Phone memory and WebKit

The phone ledger is in [Measured](#measured). In Chrome terms, the phone path settles at ≈1.3–1.4 GB and peaks at 1.6–1.9 GB at 3–8 s after the first frame. An iPhone's WebContent soft limit is ≈1.5 GB and its hard limit 2 GB.

#### Serialize landmark bakes and near builds
`measure-runtime/serialize-landmark-bakes`, `gap-webkit-iphone-ledger/serialize-landmark-bakes`, `load-memory/near-build-queue`

- **Now:**
  - Every Landmark builds on its own: at PREFETCH (`Landmark.tsx:355`), or on the phone's idle timer (`:224-236`).
  - On phones each one then bakes its impostor (`:268-273`), and every bake allocates its own 4× multisampled scratch target (`impostor.ts:425-431`).
  - Phone path: 14 bakes in flight at once. GPU memory 536 MB settled → 786–883 MB peak.
  - Desktop: 10 builds within 1.4 s of the first frame, with frame gaps of 683, 383 and 333 ms.
- **Change:** one module-level queue, nearest landmark first. One near build per frame or idle slice, and one bake at a time, so only one scratch target exists.
- **Gain:** about −250 to −300 MB of transient GPU memory on phones. The worst startup frame drops to the single largest build (~200 ms once checkBlueprint is out of the park).
- **Caveat:** bakes take 25–35 s in total (the far version stands in meanwhile), and hitches spread over the first 10–30 s instead of 8 s. Compare the worst frame in the first 30 s before and after.

#### Phone impostor budget
`buildings/phone-impostor-budget`, `load-memory/phone-impostor-budget`, `three-best-practices/phone-impostor-memory-cap`

- **Now:**
  - `BUDGET` is 24 MB per landmark (`impostor.ts:60`), and the planner fills it whatever the building's size (`:198-212`). That gives 14 atlases totalling 324 MB, at 0.97 px/m (Cintermex) up to 5.02 px/m (Niños).
  - `impostorFits` only backs off when `deviceMemory < 4` (`:333-337`). Safari has no `deviceMemory`, so iOS has no guard.
- **Change, in order of safety:**
  - (a) Apply the phone clamp when `deviceMemory` is undefined.
  - (b) Cap density at ~3–3.4 px/m. That leaves landscape views unchanged and saves 23–42 MB.
  - (c) A global ceiling of 250 MB or more, as a guard against future landmarks.
  - (d) Show impostor MB in the perf panel.
  - (e) Optionally bake only one glow atlas (glows are 92.5 MB of the 324). Re-baking at dusk would rebuild near versions mid-game, so don't do that.
- **Caveats:**
  - Don't cap at 2 px/m or set a 160 MB ceiling. The user rejected a 1.8 px/m Horno 3 impostor as "too soft" (409c758, `Landmark.tsx:105-108`).
  - Don't treat iOS as a low tier: that drops the phone impostor path entirely.
  - Show the user side-by-sides on the iPhone at 250–400 m before going below today's densities.

#### Rebuild GPU state after a context loss
`gap-webkit-iphone-ledger/context-restore-rebake`

- **Now:**
  - The only `webglcontextrestored` handler rebuilds the crown map (`parque/sun.tsx:24-32`).
  - After a loss and restore (an iOS app switch, or the GPU process killed under memory pressure), these come back empty or wrong:
    - landmark impostor atlases (phone);
    - tree impostor atlases;
    - the swatch atlas, whose JS copy was released;
    - the shadow map.
  - Reproduced: the landmark row went from 29 meshes / 16.5k triangles to 14 / 168, trees went dark, and the ground lost its paint.
- **Change:**
  - Bump an epoch on restore. Make the Landmark bake effect, `bakeImpostors`, the swatch bake, the light map and BuildingShadows depend on it.
  - Set `gl.shadowMap.needsUpdate = true`, and show the loading line while baking.
  - Don't remount the whole subtree under a key: the gardener and piñatas would vanish.
  - Re-bake swatches rather than keep their 1.5 MB JS copy, which the user chose to release (443b100).
- **Gain:** recovery takes one bake pass of 5–10 s, instead of a broken park until reload.

#### Smaller phone items

| Item (ids) | Now | Change | Gain · caveat |
|---|---|---|---|
| Phone shadow map size (`scene-drawcalls-shadows/phone-shadow-map-size`) | Phones use the desktop's 2048² map (`Park.tsx:327`, `Cielo.tsx:32`), ~33.5 MB including an unused colour target | 1536 behind `?shadow=` | −14–25 MB. Medium visual risk (thin casters crawl at dusk); needs the user's sign-off on phone screenshots |
| Phone dev transport (`gap-webkit-iphone-ledger/phone-lan-transport-and-urls`) | The phone loads 808 uncompressed HTTP/1.1 requests (61 MB, 69% inline source maps); `phone-lan.mjs:10-14` lists no park pages | Add the full park URLs (`?bench=1`, `&fauna=1`, `&impostor=0`, `?time=20`). Add a phone-only Vite config with gzip middleware and warmup, keeping `--port 3004` so it keeps its own cache directory. HTTPS/H2 is optional (certificate warning) | About −3.5 s of transfer per load at 100 Mb/s. A preview build for memory benches isn't comparable to the dev numbers already recorded |

---

## Piñata models and LOD

### Lighter far piñatas
`pinata-models/far-lod-shared-index`, `three-best-practices/pinata-far-lod-skinned`, `pinata-models/tile-detail-fade`

- **Now:**
  - Every visible piñata out to 60 m (`fauna/Fauna.tsx:23`) draws its full "simple" body:
    - conejo 35.5k triangles, plus a 3.8k nose, 7.2k of eyes and 4.6k of cards;
    - ajolote 25.5k; tortuga 19.4k; gallo 16.4k plus 5.3k of wings; venado 16–20k.
  - The documented peak is 6 drawn piñatas ≈ 210k triangles (`docs/pinata-logic-and-behaviour.md:149`).
  - Per-tile noise is also applied where tiles are 1–2 px wide (from ~24 m on desktop and ~19 m on phone), which shimmers.
- **Change:**
  - **Bake:** in `simplifyMesh`, after compaction, run `simplifyWithAttributes` on LOD0 at two errors (≈0.005–0.008 and 0.02–0.03 m). Store the results as Uint16 index arrays into LOD0's own vertices (`userData.lods`), carried by `serialize`/`deserialize`. Bump the bake format.
  - **Park:** a `usePinataLod` hook in WildView and Dweller.
    - Build index-only geometries that share LOD0's attributes (WeakMap per source).
    - Pick a level by distance with hysteresis. The first switch only where the error is ≤1 px (≥ ~16 m); the far level only after the tile fade is complete.
    - Fade per-tile detail toward the tile average, not to plain paper (`edificios/kit/mosaic.ts:98-100` shows how). Do it as a separate wrapper, because `parque/treePaper.ts` depends on `tileMaterial.ts`'s lines word for word.
    - Fade flaps out over ~0.3 s rather than toggling them; keep venado's cards.
    - Keep the per-eye hide. Fade glints out past ~30–35 m.
- **Gain:** per piñata ~25–51k (near) → 7–10k (mid) → 3–5k (far). The 6-piñata peak goes from ~210k to ~80–100k, which brings the bench's 338–395k fauna phases under 300k. Also −2–3 calls per far piñata.
- **Measure:** the perf panel's fauna rows over 30 s of walking through the herds; `?bench=1&fauna=1`; shoot.mjs side-by-sides at 10/15/30/45 m.
- **Depends on:** [sharing the region texture and stopping shared-geometry dispose](#share-per-kind-gpu-resources), or LOD geometries would point at deleted buffers.
- **Caveats:** medium visual risk. The user found jarring tree LOD swaps unacceptable (`docs/pinata-flora.md:70-71`). Show forced-level views before shipping. Re-simplifying the conejo's own LOD0 (error 0.002, normal weight 8, so 47.5k in the stage scene) is a separate look decision for the user, and must keep the lip lock and the ω mouth.

### Share per-kind GPU resources
`pinata-models/share-region-texture`, `pinata-models/baked-geometry-dispose`, `code-dup-animals/shared-gpu-resources-per-kind`, `three-best-practices/share-pinata-gpu-resources`

- **Now:**
  - `regionTexture()` makes a new `Data3DTexture`, and so a new GPU texture, on every `tileMaterial` call (`paper/tileMaterial.ts:80-90,178`). It is called per instance: conejo 2.61 MB, venado up to 1.01 MB.
  - Each instance also makes a 128² shadow CanvasTexture.
  - 83 of 90 stages dispose the species' memoised body geometry on unmount (`ConejoStage.tsx:330-336`, `GalloStage.tsx:313`, `VenadoStage.tsx:265`). Every despawn or portrait then forces surviving instances to re-upload (conejo ~1.6 MB).
- **Change:**
  - A `WeakMap<Tiles, {tex, users}>` that hands every material the same Texture object, disposed at 0 users.
  - A module-level shadow texture that is never disposed.
  - Refcount the baked geometry in `bake.ts`, or keep it for the page's life.
- **Gain:** ~13–19 MB of GPU memory with a full herd. No 2.6 MB 3D-texture upload per conejo spawn, and no buffer re-upload per despawn. This is a prerequisite for the far LOD above.

### Smaller piñata items

| Item (ids) | Now | Change | Gain · caveat |
|---|---|---|---|
| Eyes for conejo, ajolote, monarca (`pinata-models/conejo-eyes-front-detail`, `code-dup-animals/eye-defaults-drift`) | No `detail` or `front` (`ConejoStage.tsx:60-76`, `AjoloteStage.tsx:65-80`, `MonarcaStage.tsx:65-79`); 75 other stages set them | `detail: 0.5, front: true` | 3,576 → 990 triangles per eye (less in practice: eyes facing away are already hidden). Shoot face close-ups including side and top views. Keep tortuga at full detail |
| Glint into the merged eye (`pinata-models/glint-into-merged-eye`) | Glint is its own MeshBasic mesh (`Eye.tsx:367-391`) | Merge with a per-vertex `unlit` override after `opaque_fragment` (CerdoStage already does this) | −2 calls per piñata. Venado and tortuga lids add more calls |
| Flap triangles (`pinata-models/flap-four-triangles`) | `PlaneGeometry(w, l, 2, 2)`: 8 triangles per flap (`flaps.ts:79-96`) | `(w, l, 1, 2)`, with the width rim computed per pixel from `uv.x` | Half the flap triangles (conejo −2.3k, colibrí −3k). Without the per-pixel rim, every flap goes darker |

---

## Buildings

These were covered above: [checkBlueprint](#skip-checkblueprint-in-the-parks-builds), [footprints](#test-footprints-per-shape), [paper map](#build-the-intro-paper-map-lazily), [texture disposal](#dispose-landmark-textures-on-drop), [compile and cut programs](#compile-near-versions-before-showing-them-one-cut-program), [bake queue](#serialize-landmark-bakes-and-near-builds), [phone budget](#phone-impostor-budget), [zones](#skip-dormant-zone-walkers).

### Per-site LOD for the chimneys and gates
`scene-drawcalls-shadows/multi-site-landmarks-one-mesh`, `buildings/split-site-landmarks-lod`

- **Now:**
  - A landmark with `sites` measures one distance, to the nearest site (`Landmark.tsx:114,353`), and switches every site together (`:372-381`).
  - The chimneys are one 28k-triangle mesh with a bounding radius of 309 m. The gates are 6 meshes, 11.7k triangles, radius 1,142 m. Neither can be frustum-culled, and both are in the shadow pass almost everywhere.
  - At the garden, ~22k chimney and 9.3k gate triangles are full detail for things 250 m to 1.65 km away.
- **Change:**
  - Sort the merged meshes by site and use draw ranges or groups, rather than separate meshes per site.
  - Keep one far mesh per landmark, with a per-site dither uniform (a site index plus a uniform array in `fade.ts`).
  - Give the chimneys a longer near range (~450 m), so stacks C3–C6 stay full detail from the garden and only the H1 yard (673 m) goes far.
- **Gain:** −10 to −31k triangles near gates and chimneys, including at home. −6 calls and −11.7k triangles per shadow redraw almost anywhere.
- **Caveats:** the user said the chimneys are "tall and visible from the garden". Preview with `__landmarks.chimeneas.show('far')`. Separate per-site meshes would add 6–15 calls, so use the range approach.

### Instanced interior spot markers
`buildings/spot-markers-instanced`

- **Now:** one 8-triangle mesh per spot, 17–34 per interior (`interior/Spots.tsx:65-69`). They are always mounted while the interior shows (`ParkInterior.tsx:55`).
- **Change:** one InstancedMesh with `instanceColor`; turn the markers in the vertex shader or with ≤34 `setMatrixAt` calls.
- **Gain:** −16 to −33 calls inside an interior or within 40 m of a door, roughly doubling the headroom against the 30-mesh interior budget.

### Smaller building items

| Item (ids) | Now | Change | Gain · caveat |
|---|---|---|---|
| Near-version draw calls (`buildings/landmark-near-draw-calls`) | 145 near meshes over 17 landmarks: 47 are 2-triangle sign quads; some sheets are split despite sharing a material (`horno3/variants/l.ts:25`, Papalote paper+lawn, Grúa); every mesh casts shadows (`Landmark.tsx:451,454`) | (b) merge same-material sheets; (c) `castShadow=false` on sign quads and flat sheets ≤0.3 m; (a) optional per-building sign atlas with gutters and separate glow and blended materials | (b) −4 calls; (c) up to −20 shadow draws near the gardener. The total impact is 3–4× smaller than "−34 calls", because no spot has all 17 near. **(d) folding the polygon-offset layer sheets into one is rejected** |
| Sun-shade pass (`scene-drawcalls-shadows/sun-shade-pass-casters`) | Redraws every 2 s even when nothing changed (`sunShadows.tsx:27,119`): 27–55 calls, 70–127k triangles, 0.5–1.2 ms CPU, not shown in the perf panel | Landmark raises a dirty flag when a fade finishes; drop the 2 s poll | 0.5 → 0 passes/s standing still. Drawing far versions only (option a) conflicts with the user's sky-shadow look |
| Sheet attribute packing (`buildings/sheet-attribute-packing`) | 8 Float32 attributes per non-indexed vertex, 84 B (`kit/sheet.ts:131-141`); ~42 MB near + 7–14 MB per interior | Lossless only: `aPart`/`aRole` as integers, colours as Uint16 (or sRGB Uint8 decoded in the shader), keep `mosaic`/`tileFrame` Float32, preallocated arrays | Smaller than the claimed 30–40%; measure. Float16 mosaic would reshuffle tiles |

---

## Trees

Also see [step the sun](#step-the-sun-for-shadows) and the [perf panel](#make-the-perf-panel-tell-the-truth).

### Shadow proxy for tree shadow copies
`trees-flora/tree-shadow-proxy`

- **Now:** the shadow-only copies reuse the full garden model, 4.8–6.9k triangles each (`impostorTrees.tsx:130-146`), up to `SHADOW_CAP` 96 (`:42`). At the densest grove a redraw frame is 874k triangles.
- **Change:**
  - Give the shadow copies a proxy built from the mid level with shadow-tuned settings, keeping the trunk at twig precision.
  - Build it in `buildTreeSet` before `setSet`, so a shadow never changes shape after load.
- **Gain:** −523k triangles per redraw at a grove (874k → 352k). The mean image difference was 1.5/255 at 16:00. This matters mainly while the clock-driven redraws continue.
- **Caveats:**
  - `docs/pinata-flora.md:73-74` says "Never a simplified mid mesh". Shadow-only use needs the user's explicit OK and a doc exception, after low-sun side-by-sides.
  - The shadow-copy system is uncommitted work from another session.

### Smaller tree items

| Item (ids) | Now | Change | Gain · caveat |
|---|---|---|---|
| Tile region grid (`trees-flora/region-grid-crop`) | R8 3D grids span padded boxes, 6.40 MB, with 0.3–2.4% of cells painted (`arboles/variants/a/kit.ts:52-85`) | Crop to the fine mesh's bounding box ±1 voxel | −2.3 MB GPU and −2.3 MB heap, identical output. Palo verde voxel 0.04 → 0.06 needs the user's OK |
| Full trees carry the swap shader (`trees-flora/full-trees-solid-material`) | Every steady full tree pays `discard` and alpha-to-coverage (`impostors.ts:112-144`, `impostorTrees.tsx:120`), drawn in index order (`:496-498`) | Sort each kind near → far (S); a separate swap set (M) | Unmeasured; the desktop A/B was inconclusive. Use an Xcode GPU capture on the iPhone |
| Impostor fetches (`trees-flora/impostor-shader-taps`) | 12 fetches before the empty-pixel discard (`impostors.ts:606-645`) | Only: test albedo coverage before fetching normals; pass frame bases as flat varyings | Unproven: removing parallax entirely measured within noise. Octahedral normals and skipping parallax are rejected |
| Offline compressed atlases (`trees-flora/offline-compressed-atlases`) | Tree atlases are 31.8 MB RGBA8 render targets, rebaked every load | KTX2 is effort L; an IndexedDB cache of the baked bytes is the interim | On phones, landmarks (324 MB) dwarf trees (32 MB). If a KTX2 pipeline is ever built, do landmarks first |

---

## Humans

### `within()` takes the smaller bound
`humans/within-tight-bounds`

- **Now:**
  - `within(part, region)` keeps the part's bounding sphere (`humano/body.ts:86-88`), and `meshOf` sizes the grid from it (`:135-145`).
  - The mandil's panel, pocket, straps and ties are `within(fit.under(g), small region)` with a 1.33 m sphere (`vestidor/parts/pinatero.ts:162-178`). A 0.6 × 0.3 m apron is therefore sampled over a 2.7 m cube.
  - `Dressed` shows nothing until every part has loaded (`Dressed.tsx:195-206`), so after any vestidor source edit the gardener is missing for ~38 s.
- **Change:** use whichever of part or region has the smaller sphere, which is valid because the intersection lies inside both. Add the bounding-box comparison to `scripts/vestidor/check.mjs`.
- **Gain:**
  - Mandil 37.7 → 2.3 s; fitted mandils 71–85 → 2–4 s.
  - All 23 vestidor parts 64.7 → 25.1 s.
  - Gente builds speed up roughly half as much as first claimed.
- **Caveat:** grid alignment shifts the mosaic and fringe slightly: triangles ±1.4%, outlines ≤5 mm. Re-shoot the gardener and `/prototype/vestidor`.

### Room env shared and moved out of GenteStage
`humans/shared-small-room-env`, `humans/dressed-imports-gentestage`

- **Now:**
  - There are three copies of `roomScene`/`useRoomEnv`: `GenteStage.tsx:81,97`, `HumanoStage.tsx:70,86`, `MariachiStage.tsx:70,86`.
  - Each figure generates its own 6.29 MB PMREM: 107 MB in the gente lineup, plus 6.3 MB in the park for the gardener.
  - `Dressed.tsx:19` imports it from GenteStage, which pulls ~49 modules (≈530 KB of source, every gente paint and pose, six builders) into the park, jardín, edificios and árboles pages, and makes gente edits hot-update park tabs.
- **Change:** one `humano/roomEnv.ts`, with one refcounted environment per renderer at size 128. Do a side-by-side first on calavera glass (roughness 0.08), clearcoat shoes, foil and Frida's jewels; keep 256 if any differ.
- **Gain:** −4.7 MB in the park; lineup 107 → ~1.6 MB; −49 dev modules on four pages.
- **Caveat:** GenteStage and looks.ts have uncommitted Frida/Leafos edits.

### Smaller human items

| Item (ids) | Now | Change | Gain · caveat |
|---|---|---|---|
| Vestidor bake key pulls in all gente (`humans/vestidor-hash-pulls-all-gente`) | `vestidor/build.ts:5` imports `mergedByKey` from gente.ts, so the key covers 42 files instead of 24 | Move `mergedByKey`/`mergeSkinned` to `humano/merge.ts` | A Frida or Leafos edit no longer rebakes the gardener. Verify with the closure script; another path may also invalidate it. Commit hunk-only |
| Gardener shader hitch (`humans/gardener-shader-hitch`) | A program key per material instance (`humano/paint.ts:82,111`); materials rebuilt per part and disposed on swap (`Dressed.tsx:121,152`) | Cache painted materials per look for the page's life; `compileAsync` (after the night patch) before the swap | Vestidor re-selects go from 25–100 ms to ~0. A content key on its own saves nothing |
| Frida A/B/C (`humans/frida-abc-one-bake`) | Three bakes of the same 90k figure (42–70 s each); `bareNude` always meshed (`leafos/bare.ts:1076-1083`) | Build the shared figure once; build `bareNude` only on Undress | Dormant dev page. Coordinate with the Frida session |
| One key per character (`humans/per-character-bake-keys`) | Any character edit rebakes all 17 (~207 s CPU, 45% of it Frida) | One baker per gente character | Effort M |
| Merge plain rigid pieces (`humans/merge-plain-rigid-pieces`) | Pocket tools: 4 draws for 530 triangles (`parts/pinatero.ts:193-202`) | A plain key with vertex colour, roughness and metal | −2–3 draws per gardener, only if roughness is carried per vertex |
| NPC tier (`humans/npc-tier-before-npcs`) | Gente figures are 20–27k triangles and 11–24 pieces; Frida draws 70k | A far LOD, folded plain pieces and `compileAsync` on spawn, **before** NPCs reach the park (build step 6) | Future. Thinning Frida touches the look the user approved |

---

## Night

Also see [pool lights](#gate-the-pool-point-lights), [night patch before compile](#patch-night-materials-before-their-first-compile) and [step the sun](#step-the-sun-for-shadows).

| Item (ids) | Now | Change | Gain · caveat |
|---|---|---|---|
| NOCHE early-out (`night-lighting/noche-shader-trim`, `ground-water-shaders/noche-one-lookup`) | `nocheLight`/`nocheString` return early only at `uNocheNight <= 0` (`night/material.ts:80,106`), but nothing lights below `CASCADE.start` 0.25. Both sample the same texels; the pool loop has no range test | Early-out at `<= CASCADE.start` (exact); one function with one map fetch and one height fetch; `d < p.z` before `nochePool`; LightPool assigns slots only past `CASCADE.start` | Golden hour, ~15% of a game day, returns to the noon cost (~−1.2 ms at 2560×1600; the timer was inflated, the direction is confirmed). Night: ~0.1–0.3 ms |
| Night layer draws (`night-lighting/night-layer-draw-calls`) | 4 lamp InstancedMeshes plus halo and bulb Points drawn all day at size 0 (`night/Lamps.tsx:68-97`, `bulbs.ts:144`) | Hide halos and bulbs below `CASCADE.start − 0.01` (after one first draw, so they compile); merge posts and globes into 2 meshes | −2 calls always, −1 per shadow redraw, −1–2 by day. Don't fold in the plaza lamps: different shading |
| fx night vertex fetches (`night-lighting/fx-night-vertex-fetch-by-day`) | 3 `texelFetch` per tagged vertex every frame (`edificios/fx/night.ts:22-37`), although `fxNight` returns at `uNight < 0.2` | Gate the fetch branch on `uNight < 0.2` (exact) | Up to ~2M fetches per frame by day; probably ≤0.3 ms on the iPhone |

---

## Bundle, deploy and site

### Keep prototypes out of the production home bundle
`bundle-deploy-site/home-static-imports-prototypes` (production part of `bake-pipeline-devloop/route-tree-drags-builders`, `garden/route-config-imports-pull-every-stage`)

- **Now:**
  - `router.tsx:2` imports the whole route tree.
  - TanStack splits out only `component`, so every prototype route's `validateSearch`, zod, and constants imported from builders and Stages (ZooStage pulls in 17 stages) stay in the entry graph.
  - Live gggfox.com: 98 static chunks, 2.21 MB raw and 849 KB on the wire, all before `hydrateRoot`. About 50 modulepreloads. Only ~135 KB is the home page.
- **Change (a):** in `vite.config.ts:20-24`, pass `router: { routeFileIgnorePattern: process.env.SITE_ONLY ? '^prototype\\.' : undefined }`, and set `ENV SITE_ONLY=1` in the Dockerfile build stage only.
- **Change (b)**, if prototypes must stay public: constant-only route modules, plus code-split groups that keep zod and three out of the entry.
- **Gain:** 849 → ~135 KB on the wire and 98 → ~8 requests before hydration (Slow 4G: ~4.2 s → ~0.7 s). three/R3F (292 KB) then loads only with the scenes. Docker compiles ~20 modules instead of 859 files.
- **Caveats:**
  - This unpublishes the ~42 prototype pages that are live today. That's the user's decision.
  - Never run `SITE_ONLY=1 pnpm build` in the shared checkout. The route generator would rewrite `src/routeTree.gen.ts`, and every prototype page on the shared dev servers would 404.

### Put the Leafos import behind a dev-only glob
`bundle-deploy-site/leafos-gitignored-asset-import`

- **Now:**
  - `leafos.ts:17` imports `docs/reference/humans/VP/3D/Leafos/Leafos.obj?raw` and `paint.ts:4-7` imports four PNGs from the same folder, which `.gitignore:16` excludes.
  - `gente.ts:32-33` imports them statically.
  - Once Leafos and Frida are committed and merged, Dokploy's clean clone can't resolve these imports, so every deploy fails until fixed. A Vite build with the same missing imports failed in a repro.
- **Change:** `import.meta.glob(..., { eager: true, query: '?raw', import: 'default' })`, which gives `{}` when the file is missing, behind `import.meta.env.DEV`. Do the same for the PNGs.
- **Caveat:** keep the reference out of git; it is a ripped asset, ignored on purpose. Frida also depends on it, so this keeps builds green but doesn't make Frida portable.

### Pause the home 3D scenes off-screen
`gap-frame-pacing-energy/home-scenes-offscreen-pause`

- **Now:**
  - NameScene (phone) and DeckScene (desktop) render every vsync for the whole visit (`three/NameScene.tsx:8`, `three/DeckScene.tsx:239`), including when scrolled away.
  - The phone name is 700 spheres = 176k triangles plus a 53 KB upload per frame, for a 150 px header that is off-screen after 214 px of scroll.
- **Change:** an IntersectionObserver in `LazyScene` switching `frameloop` between `'always'` and `'never'`. Re-base DotName's and the shuffle's timers on `performance.now()`, because R3F resets `clock.elapsedTime` when the frameloop changes.
- **Gain:** 100% of those frames once scrolled away. That is ~6–8% of a core for the phone name and ~13% for the desktop deck at 75 Hz.

### Fewer draw calls on the home deck
`bundle-deploy-site/home-3d-drawcalls-shadows`

- **Now:**
  - Each of 164 paper pieces is its own mesh with cast and receive shadows (`PaperArt.tsx:59-66`), plus 6 meshes per card (`DeckScene.tsx:163-182`).
  - That is ~219 main-pass and ~182 shadow-pass draws per frame. The 2048² shadow map is redrawn every frame, because DotName moves.
- **Change:**
  - `gl.shadowMap.autoUpdate = false`, with `needsUpdate` set only when a card moved more than 1e-4.
  - Merge each unselected card's art into one vertex-coloured geometry.
  - DotName spheres at 10×8 segments.
- **Gain:** ~401 → ~91 calls per frame (~64 when idle). Triangles ~330k → ~190k. Phone hero 176k → 101k.
- **Caveat:** the user liked the "Rosa balls". Compare at dpr 2 to confirm they still read as spheres.

### Smaller site and deploy items

| Item (ids) | Now | Change | Gain · caveat |
|---|---|---|---|
| Prerender publishes prototypes (`bundle-deploy-site/prerender-auto-discovers-prototypes`) | `autoStaticPathsDiscovery` defaults to true; `/prototype/parque/` etc. return 200 on the live site, with no baked models | `autoStaticPathsDiscovery: false` or a path filter (`vite.config.ts:22`); or `Disallow: /prototype/` | The user's call: earlier commits (9ba1101, nginx `/pinata/`) aimed to make prototypes work in production |
| nginx compression (`bundle-deploy-site/nginx-precompressed-brotli`) | gzip level 1, no `Vary` (`nginx.conf:51-52`) | `gzip_vary on; gzip_comp_level 6;` plus manifest and plain types. Brotli needs the module or Traefik compress | 849 → 746 KB today; 427 → ~358 KB after the home fix. gzip-6 ≈ gzip-9 |
| Start the 3D fetch earlier (`bundle-deploy-site/start-3d-fetch-before-hydration`) | The scene import starts after hydration (`Home.tsx:11-12`) | A module-scope, client-only import promise reused by `lazyScene` | Only after the home-bundle fix: today three is already in the entry graph |
| Inline route CSS (`bundle-deploy-site/inline-route-css`) | 8 render-blocking stylesheets live, 6 of them prototype CSS | After the home-bundle fix: `server.build.inlineCss: true` | −1 round trip before first paint. Editing `vite.config` restarts every dev server |
| `.dockerignore` (`bundle-deploy-site/dockerignore-build-context`, `repo-tests-hygiene/dockerignore-docs-and-local-assets`) | `docs/` (≈377 MB on this branch) is in the build context | Add `docs`, `shots`, `/*.png`, `public/elegir*`, `.agents`, `.superpowers`; a pnpm store cache mount | Small in practice: Dokploy clones on the server and deploys are rare. Don't add `public/pinata` (the nginx `/pinata/` design) |
| Static files (`bundle-deploy-site/static-files-cache-og`) | Icons and manifest have no Cache-Control | 1-week Cache-Control in a location block (repeat HSTS there); optimise og.png losslessly only | Small. JPEG would change the shared Lotería card |
| DotName settled (`gap-frame-pacing-energy/dotname-settled-uploads`) | Colours re-uploaded every frame after settling (`DotName.tsx:119,122`) | Skip once settled; `frameloop='demand'` with reduced motion | Negligible, except for visitors with reduced motion |

---

## Dev loop, bake pipeline and agent tokens

### Bake pipeline

#### Bake worker imports only its own builder
`bake-pipeline-devloop/bake-worker-imports-all-builders`, `bake-pipeline-devloop/lazy-bakers-registry`

- **Now:**
  - For every job the worker runs `invalidateAll()` and imports all of `paper/bakers.ts` (`scripts/pinata-bake-worker.mjs:23-26`): 132 modules, 1.85–2.9 s, none of it shown in the `baked X in N ms` log.
  - The dev server also evaluates every builder to compute one hash (`pinata-bake-plugin.ts:66-95`), keeping a second copy (+113 MB of heap).
  - One broken builder makes every bake return 500, the browser fallback fails the same way, and every model on every page stays blank.
- **Change:**
  - Step 1 (S): pass `{ url, buildExport }` from `sourceHash`'s entry lookup to the worker and import only that builder.
  - Step 2 (M): turn `bakers.ts` into lazy loaders and hash by a transform-only walk.
  - Log queue wait, import and build times separately.
- **Gain:** −1.9–2.9 s CPU per job. The gardener outfit's 6 bakes save 12.9 s. One broken builder blanks only its own model.
- **Caveats:**
  - Editing the plugin restarts the shared dev server: land it when no batch is running.
  - `bakers.ts` and its documented format (`.claude/skills/pinata-animal/SKILL.md:51`, `docs/pinata-animals.md:315-325`) change together.

#### Route-tree imports in dev
`bake-pipeline-devloop/route-tree-drags-builders`, `garden/route-config-imports-pull-every-stage`, `repo-tests-hygiene/routetree-churn`

- **Now:**
  - 28 route files import `VARIANTS`, `*_VIEWS`, `CAST_KEYS` and similar from builders or Stages for `validateSearch`. Example: `prototype.komodo.tsx:17,23`.
  - These stay in the route tree's eager graph: 316–322 modules (42 MB transformed) on every dev page, and 3.3–5.8 s of SSR evaluation after every server restart.
  - A half-written builder breaks every page, and builder edits hot-update every open tab.
- **Change:** inline the enums in the route files, or add tiny `variants.ts` modules, without editing the builders, which parallel sessions own. Add a check that no route file reaches three.
- **Gain:** route tree 322 → ~204 modules (7.2 MB), with no three, R3F or drei. A smaller blast radius. Page boot gains less than claimed, because 3D pages need three anyway.
- **Caveats:**
  - Edit route files in place, in one batch, while no other session runs. Never rename or delete one: every running route generator goes stale.
  - Don't add `-diff` for `routeTree.gen.ts`: it breaks hunk staging of shared files.

#### Smaller bake items

| Item (ids) | Now | Change | Gain · caveat |
|---|---|---|---|
| `Math.hypot` and full-volume paint (`pinata-models/bake-hypot-narrowband`) | 121M `Math.hypot` calls per conejo bake (`sdf.ts:166-167,214`); `paint()` fills the whole volume (`conejo.ts:551-575`) | A `hypot3` helper plus a codemod; narrow-band paint with a per-animal margin (vaca ≥5 cells); a tetrahedral gradient | conejo −37%, vaca −20% from hypot; paint 1,277 → 355 ms. Require 0 differing voxels within 5 cm for every copy (region 0 is a real colour) |
| HMR recheck (`bake-pipeline-devloop/hmr-recheck-refetches-every-model`) | Every HMR event re-downloads every shown model (`bake.ts:182-199`, `no-store` at `plugin.ts:209`) | ETag plus 304; ≤2 concurrent per tab | Small per event; no frame spikes while agents edit |
| Queue priority (`bake-pipeline-devloop/bake-queue-priority-and-cap`) | One FIFO queue per server (`plugin.ts:104-146`) | A priority parameter: page > shoot > prefetch | A machine-wide cap would slow ten-builder batches |
| Cross-port cache (`bake-pipeline-devloop/cross-port-bake-dedupe-atomic-write`) | Non-atomic `writeFileSync` (`:205`); duplicate bakes across ports | Write to a tmp file then rename (S); a lock directory (M) | No half-written reads |
| Format (`pinata-models/bake-format-cheap-fixes`, `three-best-practices/bake-quantize-meshopt`) | 67 cached geometries use u32 indices under 65,536 vertices; flaps stored as JSON | Downcast in `serialize`; flaps as typed arrays. Optionally the lossless meshopt codec (−17%), or Int16 normals (−34%) | Dev/LAN only. Int8 normals are rejected: they change tile planes at 0.21% of vertices |

### Shots and slots

#### Shoot settle signal
`bake-pipeline-devloop/shoot-fixed-settle-wait`

- **Now:** `open()` waits for bakes and then a fixed 3.5 s for each query (`shoot.mjs:52-67`). A bake still pending at 180 s falls through silently and produces blank ~8 KB frames.
- **Change:**
  - An init script in `shoot.mjs` that waits until triangles, programs, geometries and textures are stable for ~15 frames, keeping 3.5 s as the fallback. This needs no app edit; `AnimPanel.tsx` has others' uncommitted edits.
  - Count a pending bake at timeout as an error.
- **Gain:** ~2.5–3 s per query, ~20–25 s per 31-query run. A slot is held ~45 → ~20 s. No silent blank frames.
- **Caveat:** don't use a frame-stability settle in the building or flicker scripts without busy flags, or they'd capture pop-in.

#### Shoot slots for every Chrome launcher
`bake-pipeline-devloop/shot-scripts-bypass-slots`, `gap-perf-budget-gate/timing-only-on-solo-rig`

- **Now:** only `shoot.mjs` calls `acquire('shoot')`. These launch the heavy park scene with no slot and at normal priority: `parque/shots.mjs:23`, `motion.mjs:34`, `walk.mjs:13`, `edificios/shot.mjs:21`, `inside.mjs:20`, `park-inside.mjs:25`, `vestidor/shots.mjs:22`.
- **Change:** add `await acquire('shoot'); setPriority(10)` to each. Leave `sheet.mjs` alone (static HTML, ~0.5 s). Add a `--solo` mode that takes every slot, for timing A/Bs.
- **Gain:** Chromes are capped machine-wide, which protects the user's live tab. Timing numbers stop varying by 98% with whatever else is running.

### Make the perf panel tell the truth
`trees-flora/perf-panel-shadow-layer`, `scene-drawcalls-shadows/perf-panel-misattributes`, `measure-runtime/perf-panel-accuracy`, `gap-webkit-iphone-ledger/perf-panel-bytes-and-cpu-time`

- **Now:**
  - `PerfProbe` builds its rows from `scene.traverseVisible` (`jardin/perf.tsx:65-77`): every visible mesh × its instances, without testing `o.layers` against the camera. The trees' shadow-only copies on `SHADOW_LAYER` 12 (up to 96 instances) count as drawn every frame: by Horno 3 the panel showed trees 449k (62%) while the main pass drew ~155.6k; at a grove 745–752k against ~163k; at night 611k of which 599k were shadow-only. The night spec's "trees cost 611k of 789k (77%)" is this artefact.
  - The totals (`perf.tsx:85-86`, `bench.tsx:81-82`) are the last `gl.render` only, and `gl.info` resets per render, so the sun-shade pass (27–55 calls, 70–127k triangles every ≤2 s) is never counted; a sample on a BuildingShadows frame (`Park.tsx:349` runs before the probe at `:372`) shows that pass instead of the frame.
  - The "memory" row shows object counts (`198 geometries · 180 textures · 139 shaders`, `perf.tsx:148-151`), not bytes, although `docs/game-vision.md:153` calls it GPU memory. fps and frame ms are vsync-capped (60 / 16.7 while the GPU timer read 8.1 ms and CPU 2.8 ms), so headroom is invisible, and sync shader compiles (0.6–11.5 s stalls) never appear.
- **Change:**
  - Count where the draws happen: wrap `gl.renderBufferDirect` once and accumulate calls and triangles by perf tag and by pass (main, shadow inside `shadowMap.render`, sun-shade on layer 11, other); `gl.info.autoReset = false`, reset in a negative-priority `useFrame` at the start of each frame. Rows split per pass; a "trees (shadow)" row with triangles × redraws/s.
  - GPU ms from `EXT_disjoint_timer_query_webgl2` around `gl.render` when available (desktop Chrome/ANGLE); CPU ms as time inside the R3F loop; a "compile stalls" figure (ms in `getProgramParameter`/`getProgramInfoLog` over the last 2 s, or new programs per frame).
  - Every 2 s: bytes by tag for uploaded textures (w × h × bytes per texel × 4/3 when mipmapped, render targets reached through material uniforms and light shadow maps included) and geometry attribute byteLength; a WeakRef `trackCanvas()` exported from `jardin/quality.tsx` and used by `fx/map.ts`, `kit/sign.ts` and the interior prints. Show "GPU ≈ X MB · canvases Y MB · ≈ Z of ~1,500 MB". Measure the traversal's own cost (estimated 1–3 ms per 2 s).
  - Lift the per-draw accounting from `perf-review-2026-10-15/scene-drawcalls-shadows/measure4.mjs` into `PerfProbe` and `ParkBench`; fix the panel's "drops while the camera moves" note (`perf.tsx:147`), which is false today.
- **Gain:** no runtime gain. The breakdown the user reads becomes true (trees ~155–163k, not 449–750k), hidden passes show up, headroom and compile hitches become visible, and the phone's memory becomes a number to read against the ~1.5 GB limit. Every later phase is measured with this.
- **Measure:** at (-8.7, 693.5) and by Horno 3, the rows should sum to the renderer's total; a "sun-shade" row should appear every ~2 s in the fly-over; the panel's GPU ms should match `measure-runtime` idle.gpuMs and its MB match `gap-webkit-iphone-ledger/run.mjs` totals within ~5%.

### Perf budget gate

The cited budgets live in prose in five docs, so nothing turns a number into a stop. Examples: 0fab3da measured its own regression (103 → 137 calls) and was committed anyway; 800e94c was fixed 62 min later; the animal sweep happened afterwards.

#### Layer-1 landmark gate (Node)
`gap-perf-budget-gate/l1-node-landmark-budget-gate`

- **Change:**
  - Add `scripts/perf/landmarks.mjs`. It bundles every LANDMARKS variant, `far.ts` `buildFar` and each interior with esbuild, the way `edificios/walk.mjs:107-111` does, with a canvas shim. It takes 2–4 s and the output is deterministic (md5-identical over 3 runs).
  - FAIL when:
    - near > 40k (tier L) or > 15k (tier N);
    - far > 6k;
    - interior > 80k (warn at 60k; Cintermex's 68.5k is the user's accepted real-scale stretch);
    - the worst-spot landmark draws exceed the baseline by more than 2.
  - Add it as a skill step beside the bench (`pinata-building/SKILL.md:76,94`, `docs/pinata-buildings.md:295`). Don't replace the bench: it is the only fps source.
  - No pre-commit hook in the shared worktree: it would measure other sessions' half-written files.
- **Gain:** it would have failed e582de6 at commit time (worst spot 78 → 109 draws), 16.7 h earlier than the fix.

#### Animal gate in the builder loop
`gap-perf-budget-gate/animal-scene-gate-in-loop`

- **Change:**
  - Count GL calls per variant, at ~3.5 s per page; the count equals the panel on 10 of 10 pages.
  - FAIL above 25k triangles or 15 calls (+10%).
  - Add a `perf` field to `BUILD_SCHEMA` (`scripts/workflows/pinata-animal-loop.js:36-46`) so the counts reach the user with the links.
  - Today it flags: conejo 47.5k (+90%), ajolote, jaguar and caballo 32–33k.

#### Smaller gate items

| Item (ids) | Change | Note |
|---|---|---|
| Layer-2 GL counter views (`gap-perf-budget-gate/l2-gl-counter-fixed-views`) | WebGL-call-level counts at fixed views in three parallel profiles (desk-noon, desk-night, phone-noon). 50–85 s; medians identical in 14 of 17 views | Hard caps on phone-noon only until the user decides whether 300k/120 also applies to desktop (horno3 view is 304.7k today). Holds more than one shoot slot |
| Worst-spot views (`gap-perf-budget-gate/worst-spot-not-benched`) | Add the cluster (10, 510) and horno3 (150, 470) views; optionally a cluster phase in `bench.tsx` | The bench never goes past z = 120. Edits to `bench.tsx` are allowed |
| Baseline file (`gap-perf-budget-gate/baseline-format-and-hooks`) | `scripts/perf/baseline.json` with provenance, budgets, noise-derived tolerances and an `accepted` list | Accepted entries: Horno 3 whole on desktop, the Cintermex interior, night's +5–6 noon calls |
| Timing (`gap-perf-budget-gate/timing-only-on-solo-rig`) | Gate on counts and memory; timing only in solo interleaved A/B runs | Measured mean-frame spread on the shared rig: 98% |

### Agent tokens and code duplication

#### Lean builder agent type
`repo-tests-hygiene/builder-agent-type-lean-tools`

- **Now:** builders spawn as `general-purpose` (`pinata-animal-loop.js:130`). Their first turn is 60–62k tokens against a 1.5–6k-token prompt: tool schemas, the deferred-tool list, skills and MCP instructions, re-sent every turn for 104–133 turns.
- **Change:**
  - Add `.claude/agents/pinata-builder.md` with a tools allowlist (Read, Write, Edit, Bash, Grep, Glob, WebSearch, WebFetch).
  - Add `!.claude/agents/` after `.gitignore:12`.
  - Set `agentType: 'pinata-builder'`.
  - Check the allowlist against a recent builder transcript before switching.
  - Leave `MEMORY.md` alone.
- **Gain:** est. 25–35k fewer tokens per turn, ≈3M cache-read tokens per builder pass and ~60M per batch of ten. Builders also lose the browser-pane tools they aren't supposed to use (`loop.js:62`).

#### Smaller token items

| Item (ids) | Change | Gain · caveat |
|---|---|---|
| Split the animals doc (`repo-tests-hygiene/split-animals-doc-under-read-cap`) | Move §10 (`docs/pinata-animals.md:348-669`, the loop guide and history) to `docs/pinata-animals-loop.md`; point `SKILL.md:94` there | −10–14k doc tokens per builder. Builders already range-read the Pitfalls (42 of 43), so this is tokens only. Wait for the uncommitted §10 edits |
| Renders and self-check (`bake-pipeline-devloop/self-check-reads-every-render`, `repo-tests-hygiene/builder-renders-jpeg-and-sheets-first`) | Reword `SELF_CHECK` (`loop.js:76`) to: sheets first, full-res face and eat close-ups required. Optional JPEG for builder-internal renders | Builders already read ~15 sheets and ~10 renders per pass. JPEG saves bytes, not tokens. Keep sheets the user sees as PNG or q ≥ 90 |
| Shared kits (`code-dup-animals/stage-rig-kit`, `code-dup-animals/model-pure-helpers`, `code-dup-animals/mouth-groove-kit`, `code-dup-animals/bird-kit`, `code-dup-animals/rig-weights-paint-flaps-kit`, `code-dup-animals/route-search-base`, `code-dup-animals/builder-template-after-kit`) | Stage scaffolding (L), pure helpers (M), mouth, bird and skinning kits (M–L), a zod search base (M), then repoint the loop | No runtime gain; ~1–4k output tokens per scratch run. Rules: byte-identical bakes per migration; frozen, additive-only kits (a kit edit rebakes every importer); one animal per commit after its loop ends; gallo last; a generic `<Pinata kind>` only via dynamic import; the search base touches 84 route files (one quiet batch) |
| `.agents/skills` (`repo-tests-hygiene/agents-skills-copy-drift`) | No action. Codex's import sync re-copies it per checkout; optionally ignore `.agents/` | Identical today |

---

## Repo and disk

| Item (ids) | Now | Change | Gain · caveat |
|---|---|---|---|
| Stale build outputs (`repo-tests-hygiene/delete-stale-build-outputs`, `bundle-deploy-site/public-bins-choosers-disk`) | `dist/` 108 MB (Sep 24); `public/pinata` 80 MB (stale since Sep 25: 3 orphan files, 15 entries never baked, nothing reads them); `public/elegir3` 24 MB; `public/elegir4` 25 MB; `arboles-switch.png`; `shots/` | Only with the user's OK: delete `dist`, `public/pinata`, `elegir3`, the png and `shots/`. **Keep `elegir4`:** it is the live chooser for the caracol pick | ~210–238 MB. If models ever ship: re-collect and bake, write only `.gz`, `gzip_static always; gunzip on;` |
| Dev caches (`repo-tests-hygiene/prune-dev-caches`) | 8 dead per-port Vite caches (3007, 3010, 3013, 3014, 3017, 3021, 3031, 3032), 200 MB; bake cache 367 MB | Remove the dead ports' caches. Prune the bake cache by source hash (keep the newest hash per model), **not** by mtime: that would delete 81 warmed vestidor entries | ~200 MB now. Editing the plugin restarts the servers |
| Reference PNGs (`repo-tests-hygiene/reference-png-to-jpeg`) | 151 PNGs, 133.8 MB | JPEG q85, capped at 2048 px (no upscaling), for agent-made composites; shot scripts accept `.jpg` | Working tree −100 MB. Clones grow +32 MB without a history rewrite. Ask before touching the user's pasted originals; check the 34 files with alpha |
| Git objects (`repo-tests-hygiene/git-maintenance-loose-objects`) | 506 loose objects (24 MiB) | `git prune-packed` while no session is committing | ~21 MiB. Leave `.git/worktrees/*/refs` alone: it is an empty directory git creates |

---

## Measured

The rig: Apple M3 Max; headless or headed Chrome on ANGLE/Metal; the `:3003` and `:3005` dev servers (React dev build, StrictMode, unbundled Vite). Desktop was 1280×800 at DPR 2 (canvas 2560×1600) unless noted; phone emulation was 390–393×844–852 at 3× with touch (canvas 585–589×1266–1278 at the 1.5 cap, no MSAA, Flecos). Other sessions' Chrome jobs shared the GPU, so only paired A/B deltas within one page are reliable. GPU ms come from `EXT_disjoint_timer_query_webgl2` or paired wall-clock batches. **No real iPhone or Safari was measured.** Phone figures are Chrome emulation or projections; the Safari protocol below is how to confirm them.

**Park load (desktop, warm Vite, warm Metal cache)**

| Measure | Value |
|---|---|
| FCP | 132 ms |
| First draw | 14.3 s |
| Settled | 21.1 s |
| Long tasks | 49, totalling 19.0 s |
| `placeLandmarks` | 10.2 s (`footprintOf` 9.2 s, of which `polyDist` 8.5 s self) |
| `buildGroundMap` | 1.66 s (single task 1.7–2.3 s) |
| `checkBlueprint` | 0.82 s |
| `joinPaving` | 0.45 s |
| Tree builds | 0.51 s |
| Shader sync waits | 3.8 s |

- Phone emulation: first draw 15.2 s, settled 46.8 s, shader sync 27.6 s, one 10.8 s task.
- Cold Metal cache: 30.4 s of shader sync, settled 49 s.
- Cold Vite: first draw 22.2 s.
- Jardín: first draw 1.5 s, a 4.5 s first-frame compile, settled 7.8 s.
- Over Wi-Fi-like latency (10–30 ms RTT), the first "Cargando" line appears at 5.2–9.6 s.

**Steady state (desktop)**

| State | Measure |
|---|---|
| Idle | 60 fps (vsync), GPU 8.1 ms, CPU busy 2.8 ms per frame, 79 calls, 215k triangles |
| Walk | 53.6 fps, worst frame 617 ms (589 ms of it shader compile) |
| Fly | 36.9 fps, worst frames 1.8 s and 1.1 s (`getProgramInfoLog` 3.6 s of 4.8 s busy) |
| Fauna on, idle | 92–147 calls, up to 328k triangles, 6.8 ms busy per frame |
| Phone emulation, idle | GPU 1.5 ms, 67 calls, 167k triangles |

- The ground is 55–95% of GPU time; hiding it saves 5.4–12.8 ms at 2560×1600.

**Budgets at fixed spots (1280×800, desktop noon)**

- Bench phases: Nave Lewis 297.5–307.7k triangles and 87 calls; lake 299–309k and 90–91 calls.
- Horno 3 view: 304.7k triangles, over the cap.
- Cluster (10, 510): 69–72 calls median, peaks 126–139.
- Phone noon: the Horno 3 view is 247–253k.

**Shadows**

- Redraws: 0/s still, 1.3–1.4/s walking, 15–17.4/s with the clock running.
- Per redraw: +19–31 calls and +67–93k triangles; at a grove the frame reaches 874k triangles.
- The sun-shade pass: 27–55 calls and 70–127k triangles every ≤2 s, not shown in the panel.

**Compiles**

- Cold park: 93 programs in 20.7 s; the landmark fx group is 28 programs in 10.8 s.
- Night-patch double compiles: 29–38 stale programs at load.
- Impostor bake off-screen render: ~45 duplicate linear programs.

**Memory, phone path** (Chrome, after GC, defaults)

| Item | MB |
|---|---|
| Landmark impostors | 324 |
| Other landmark textures | ~72 |
| Trees | 38 |
| Shadow map | 32 |
| Ground | 17 |
| Gardener env | 18 |
| Geometry on GPU | 33 |
| **WebGL total** | **536 (peak 786–883)** |
| 2D canvases (fx maps 272) | 342 (peak 392–2,010) |
| JS heap | 102–200 |
| ArrayBuffers | 152–194 |

- Total ≈1.29–1.40 GB settled; peak 1.6–1.9 GB typical, 2.0–3.3 GB when garbage collection is late.
- Against an iPhone's ≈1.5 GB soft and 2 GB hard WebContent limits.

**Soak (desktop tour, 44.6 min)**

| Measure | Start → end | Rate |
|---|---|---|
| Heap after GC | 163.5 → 312.6 MB | +3.85 MB/min |
| GPU textures | 399 → 3,292 MB | +72 MB/min |
| Rapier WASM | 47.8 → 76.3 MB | then flat |
| Minor GC per 12 s | 41 → 307 ms | |

- Near rebuilds: 497 an hour; interior rebuilds: 288 an hour. 2,082 of 2,186 program links were relinks of identical sources.
- Frame tails stayed flat: p95 ~16.8 ms early and late.
- Phone path, 22.4 min: ledger 1.19 → 3.45 GB.

**Compositor and pacing**

- Any `backdrop-filter` puts ~98% of frames in CALayer fallback. It costs +2.4–2.9 ms GPU per frame on desktop (+4 with fauna) and +0.95–1.28 ms in phone emulation.
- Park idle at native 75 Hz: GPU process 20–36% + renderer 16–33% of a core. At 30 fps: ~10% + 9%.

**Site (live)**

- Home: 98 chunks, 2.21 MB raw, 849 KB on the wire before hydration; the home itself is ~135 KB.
- The phone name scene keeps rendering at 75 fps when scrolled to the bottom.

**Animals (stage scene)**

| Animal | Triangles / calls |
|---|---|
| conejo | 47.5k / 7 |
| ajolote | 32.2k |
| jaguar | 32.8k |
| caballo | 32.4k |
| tortuga, monarca, gallo, venado, burro, cerdo | ≤25k |

**Dev loop and agents**

- Bake: the `bakers.ts` import costs 1.85–2.9 s per job. The gardener outfit: 12.9 s of import and 39.9 s of build (the mandil alone 34–38 s).
- Fresh bakes: conejo 3.6–4.1 s, vaca 13–22 s.
- Builders: first turn 60–62k tokens; images are 10.9% of builder input; `shoot.mjs` median 20 s per call.

**Safari check, for the user** (iPhone 14 Pro, ~10 min; full steps in `perf-review-2026-10-15/gap-webkit-iphone-ledger` and `gap-compositor-dom-overlays`)

1. Run `pnpm test:phoneLAN`. Open `http://<LAN-IP>:3004/prototype/parque?bench=1`, then `…&fauna=1`, then `…&impostor=0`, and copy each results block.
2. In Web Inspector → Timelines, record Memory, CPU and Rendering Frames for 90 s from load. Note the peak and settled memory, and frames over 33 ms.
3. Run `document.head.insertAdjacentHTML('beforeend','<style>*{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}</style>')` and compare fps. For the true GPU number, use Instruments → Metal System Trace and look at backboardd.
4. Switch to another app for 30 s and come back. Note whether far landmarks and trees survive.
5. If the tab reloads by itself, read `JetsamEvent-…` under Settings → Privacy & Security → Analytics Data for `com.apple.WebKit.WebContent` (reason, rpages).

---

## Already well-optimized

- **Terrain:** a CDLOD quadtree, one instanced draw plus the skirt, heights read on the GPU, ~31–40k triangles. Ground distance-field maps deliberately have no mipmaps.
- **Shadow map:** `autoUpdate` off; redraws only on change (0/s at rest without the clock), capped at 20/s, with a 4 m snap. Piñatas and the gardener use instanced blob shadows, so they cost nothing in the shadow pass. Tree shadow copies are chosen by the sun's patch, so they don't swap as the camera turns.
- **Trees:** instanced per kind (≤~26 calls). 6.6k impostors in 4 draws (~13k triangles). Judged 4×/s with hysteresis. Precompiled with `compileAsync`. The LOD logic costs ~0.016 ms per frame.
- **Landmarks:** dithered LOD with 25 m hysteresis, prefetch at 420 m and drop at 760 m. Far versions are one call each (345–4.5k triangles). Desktop never bakes impostors. Sheets are merged per material. The mosaic is procedural, with no textures. Code is split by dynamic import.
- **Programs:** every `onBeforeCompile` material has or inherits a `customProgramCacheKey`. Night look C keeps the light count constant, so dusk and dawn don't recompile (137–139 programs across hours).
- **Phone defaults:** DPR 1.5, MSAA off, Flecos, no pool lights, a 1024² building-shade map.
- **Night:** the light map is painted once (13–19 ms, 3 MB). 12.9k string bulbs in one Points draw. NOCHE returns early by day. Plaza lamps are mounted only near their landmark.
- **CPU:** fauna AI thinks every 0.2 s, staggered (`sim.tick` 0.04–0.1 ms per frame). Collision uses grids. Garbage collection is negligible. Saves are cheap. Scene traversals take <0.1 ms. Per-piñata pose ~1.5 µs; gardener pose ~3 µs. Rapier is paused away from zones.
- **Garden:** pieces are instanced. Heightfield flushes upload only touched rows. Grass is 7 triangles per tuft, re-seated only in the changed patch. The skirt is ~3k triangles. Crops recompute ≤1×/s.
- **Load:** `park.json` via `?url`. The swatch, tree and landmark impostor bakes are staggered, with `compileAsync` and async readback. The outfit is preloaded in the route loader. ZoneWalk is lazy. The loading line is up within 80–136 ms.
- **Bakes:** the cache is keyed per builder's own import closure, so editing one animal rebakes only that animal. Builds run in worker threads. The PNB2 binary is gzipped. Skin is 8-bit. Bakes are memoised per page. The source hash is checked before and after each build.
- **Tooling:** TypeScript 7 checks the whole project in 1.6 s. `test:fauna` runs in 0.6–0.7 s; `check.mjs` in 6.6 s. optimizeDeps is stable, and the per-port cache directory prevents 504s. All prototype routes are `ssr:false`. ProtoNav is lazy. `slot.mjs` pools run at nice 10.
- **Site:** home 3D is lazy and client-only; hashed assets are immutable; HTML is `no-cache`; fonts are self-hosted woff2 with preload and swap; Traefik provides H2/H3 and HSTS; the image is a multi-stage nginx build; the bake plugin is serve-only.
- **WebKit compatibility:** float textures are Nearest, so there is no dependence on `OES_texture_float_linear`. Half-float height filtering is core WebGL2. MSAA asks for 4 samples, the maximum. No `flat` varyings. Canvases are ≤2048².
- **Not worth doing:**
  - BatchedMesh, for far versions or skinned piñatas;
  - occlusion culling;
  - WebGPURenderer (196 `onBeforeCompile` patches, and slower CPU on many-mesh scenes);
  - OffscreenCanvas rendering;
  - KTX2 for textures generated at runtime;
  - reversed-Z;
  - reordering the sky dome;
  - consolidating scene traversals;
  - a lower AI or save rate;
  - a shared browser context in `shoot.mjs`;
  - a palette shape cache;
  - lowering the tree impostor distance without sharper atlases;
  - size-aware landmark near distances (they bring forward the plain far versions);
  - per-material no-discard landmark variants (no change on Apple GPUs);
  - merging the skyline.

## Checked and rejected

Dropped findings:

- `ground-water-shaders/impostor-parallax-small`: refuted. The shader description was right, but removing parallax measured within noise, and the parallax step fixes the motion ghosting the user complained about (72a860d).
- `night-lighting/lightmap-no-mips`: refuted. The map really is 3 MB RGBA8 without mips, but the claimed sampling cost and the claim that it causes the 400 m sparkle did not hold up.
- `gap-webkit-iphone-ledger/webkit-compileasync-is-synchronous`: refuted. The premise is out of date. Keep the existing `compileAsync` call sites.
- `gap-webkit-iphone-ledger/checkshadererrors-off-outside-debug`: no reliable difference in a Chrome A/B, and never measured in WebKit.
- `gap-compositor-dom-overlays/canvas-alpha-false`: free and pixel-identical, but no measured speed-up in Chrome. Optional step 7 of the Safari check.

Rejected parts of surviving items:

- **Night patch:** dropping the Canvas `dpr` prop with the R3F upgrade (phone goes to dpr 2). `withNoche` inside `tileMaterial` or other factories (tree rim lost, portraits pick up the park light map, against the night spec). A global `gl.compile` wrapper (strips the bake materials' patch).
- **Shadows:** throttling redraws inside `ShadowMap` (shadows slide). A fixed 0.15° sun step at low sun (golden-hour ticks).
- **Phone impostors:** a ρ* = 2 px/m cap or a 160 MB ceiling (the user rejected 1.8 px/m as too soft). Treating iOS as a low tier.
- **Buildings:** folding the polygon-offset layer sheets into one with a z bias (the flicker rule). Far-only sun-shade casters (the user wants building shadows from the sky). A subtree key remount on context restore (blanks the gardener and piñatas).
- **Gate:** an interior FAIL at 60k (the user accepts up to ~80k for real-scale rooms). Replacing the park bench with the Node gate. A pre-commit hook in the shared worktree.
- **Piñata LOD:** removing glints at 10 m; toggling flaps hard at 35 m; dropping the venado's cards.
- **Packing:** Int8 normals, Float16 mosaic or tileFrame, Uint8 linear colours (all change the mosaic).
- **Precompile:** studio lights casting shadows for portraits. `frameloop='never'` during the compile gate. Lazily mounting visitors (moves the fetch into play; arrivals measured 9–39 ms).
- **Repo:** mtime-based bake-cache pruning. Deleting `.git/worktrees/*/refs`. `.dockerignore` of `public/pinata`. `-diff` on `routeTree.gen.ts`. A narrow-band paint with a fixed 2-cell margin. Folding `MEMORY.md`.
- **Landmark modules:** prefetching all landmark modules (`load-memory/landmark-module-waterfall`). Each request takes 0–3 ms (~35 ms in total), and prefetching every variant breaks "pay only when in view".
- **Draw calls:** a skyline merge on phones (~0 saved). Fixing the blueprint check with `import.meta.env.DEV` (the user plays in dev).

## Order of work

0. **Before the next merge to `main`.**
   - Leafos dev-only glob (#7).
   - Ask the user whether prototypes stay public. Then: the `SITE_ONLY` route ignore and prerender filter (#6), `gzip_vary` and `comp_level 6`, and the home off-screen pause (#21).
1. **Load-time wins with identical output.** Footprints (#2), the checkBlueprint park switch plus a Node test (#1), the lazy paper map (#3), impostor render-target restore (#15), ground-map shortcuts, the route loading line (#19), interiors triggered by doors. Then the StrictMode abort (#8), once the uncommitted `step()` work lands.
2. **Instruments, before tuning the GPU.**
   - Perf panel truth (#18): rows split by pass, MB, GPU and CPU ms, compile stalls.
   - The layer-1 landmark gate, GL-counter views including the cluster and Horno 3 spots, and the animal gate in the loop.
   - The shoot settle signal and slots for every Chrome launcher.

   Later phases are measured with these.
3. **Leaks.**
   - R3F 9.8.2 or a `pnpm patch` (#4), keeping `dpr`; the shared servers need a scheduled restart.
   - Texture disposal plus `setPatched(null)` (#5); flap InstancedMesh and Flowers disposal.
   - Shared region texture plus refcounted baked geometry. This is required before the piñata LOD.
   - Zone sleep, after the dormant-walker gate. The rebuild cache comes last and must agree with texture disposal.
4. **Compile pipeline, in this order.**
   1. Night patch before first compile (#10).
   2. Near versions compiled before showing, plus one cut program (#11).
   3. Compile behind the loading line.
   4. Piñata and portrait precompile; the gardener's materials cached per look.
5. **Per-frame GPU and CPU.**
   - Blur removal (#9), all panels at once, with the ProtoNav owner.
   - Pool light gate (#13); ground fade skip plus Briznas (#14); `shadows="percentage"`; plot culling (#17).
   - Sun stepping (#12), with the user checking golden hour.
   - Dormant walkers (#16) and paused static worlds; tap proxies (#20); hidden-piñata pose; labels.
   - Night early-outs and draw calls; instanced spot markers; the sun-shade dirty flag; garden instance ranges.
6. **Content work that needs the user's sign-off.**
   - Piñata far LOD (#22), after phase 3, with side-by-sides at 15/30/45 m. Eyes for conejo, ajolote and monarca. The conejo's LOD0.
   - Per-site chimney and gate LOD, with a chimney near range.
   - Phone memory: the bake queue, then the density cap ≥3 px/m and the iOS clamp, then the context-restore epoch, then the phone shadow map at 1536 behind a flag.
   - Tree shadow proxy, with a doc exception. Near-version draw trims (b) and (c).
7. **Dev loop and tokens.**
   - `within()` bounds (#24); bake worker single-builder (#23), then the lazy registry.
   - Route-tree enums (one quiet batch); the roomEnv module; the vestidor merge module; hypot and narrow band.
   - Lean builder agent; the doc split; HMR ETag. Kits opportunistically, one finished animal at a time.
8. **Housekeeping, with the user's OK.** Stale outputs (keep `elegir4` until the caracol is picked), dev caches pruned by hash, JPEG for agent-made composites, `git prune-packed`, `.dockerignore`.

## Coordination

- **Files with another session's uncommitted edits.** Build on the working tree, not HEAD, and commit only your own hunks: `parque/load.ts` (the `step()` loading work), `parque/Park.tsx`, `parque/faunaGame.tsx`, `parque/Hands.tsx`, `parque/impostorTrees.tsx` (the tree shadow-copy system), `edificios/walk/{Walk,ZoneWalk,walker}.tsx/ts`, `edificios/zone.ts`, `gente/{gente,looks}.ts`, `gente/GenteStage.tsx`, `paper/{AnimPanel.tsx,bakers.ts}`, `docs/pinata-animals.md` §10, `package.json`, and the untracked `nav/`, `gente/leafos/`, `gente/frida/`.
- **Edits that disturb the shared dev servers on 3000/3003/3004:**
  - `vite.config.ts` and `scripts/pinata-bake-plugin.ts` restart every server.
  - Route files must be edited in place, never renamed or deleted, and edited in one batch while other sessions are idle.
  - A `node_modules` change (the R3F upgrade) needs a restart scheduled by the user or the main session.
- **Shared kit files** (`edificios/kit/check.ts` and the rest of `edificios/kit/`, `paper/*`): message the other building and animal sessions first, and commit those changes on their own. Animal kits must be frozen and additive-only, and every migration must produce byte-identical bakes.