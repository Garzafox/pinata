// PROTOTYPE — the zoo: every piñata model on one stage, at its real size beside the others, each on its own clock.
// Four rows, small creatures in front, the big ones behind them and the people (every variant) at the back so nobody hides anybody; a name tag over each one
// flies the camera to it. The whole cast plays the same kind of clip at once:
//   move   each one's walk (the colibrí hovers, the monarca flutters, the conejo hops)
//   idle   standing about
//   show   each one's party piece (the gallo crows, the vaca moos, the jaguar attacks, the tortuga hides…)
import { type ComponentRef, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import type { AnimControls } from '../paper/AnimPanel'
import { advance } from '../paper/AnimPanel'
import type { V3 } from '../paper/sdf'
import { AjolotePinata } from '../ajolote/AjoloteStage'
import { BurroPinata, FOX_OUTLINE } from '../burro/BurroStage'
import { CaballoPinata } from '../caballo/CaballoStage'
import { CarneroPinata } from '../carnero/CarneroStage'
import { CerdoPinata } from '../cerdo/CerdoStage'
import { CocodriloPinata } from '../cocodrilo/CocodriloStage'
import { ColibriPinata } from '../colibri/ColibriStage'
import { ConejoPinata } from '../conejo/ConejoStage'
import { GalloPinata } from '../gallo/GalloStage'
import { VARIANTS as HUMANO_VARIANTS } from '../humano/humano'
import { HumanoBody } from '../humano/HumanoStage'
import { JaguarPinata } from '../jaguar/JaguarStage'
import { LlamaPinata } from '../llama/LlamaStage'
import { VARIANTS as MARIACHI_VARIANTS } from '../mariachi/mariachi'
import { MariachiBody } from '../mariachi/MariachiStage'
import { MonarcaPinata } from '../monarca/MonarcaStage'
import { FOX_VIEWS, Fox, withPaper } from '../pretztail/PretztailStage'
import { TortugaPinata } from '../tortuga/TortugaStage'
import { VacaPinata } from '../vaca/VacaStage'
import s from './Zoo.module.css'

export type ZooClip = 'move' | 'idle' | 'show'

/** what a cast member needs to stand on the stage */
interface Props {
  at: V3
  yaw: number
  cam: V3
  anim: AnimControls
  flaps: boolean
}

interface Member {
  key: string
  label: string
  /** 0 front (small) · 1 middle · 2 back (big) · 3 behind them all (the people) */
  row: 0 | 1 | 2 | 3
  /** how much of the row it takes up (world units), and how high its label floats */
  width: number
  height: number
  clips: Record<ZooClip, string>
  draw: (p: Props) => ReactNode
}

/** the fox sits at its own origin, facing +x: placed and turned by a group, its eyes told where the camera is in its
 * own space */
function ZooFox({ at, yaw, cam, anim, flaps }: Props) {
  const cfg = useMemo(() => {
    const c = Math.cos(yaw)
    const sn = Math.sin(yaw)
    const d: V3 = [cam[0] - at[0], cam[1] - at[1], cam[2] - at[2]]
    const local: V3 = [c * d[0] - sn * d[2], d[1], sn * d[0] + c * d[2]]
    return withPaper({ ...FOX_VIEWS.threequarter, cam: local }, 'relief', undefined)
  }, [at, yaw, cam])
  return (
    <group position={at} rotation-y={yaw}>
      <Fox view="threequarter" cfg={cfg} outline={FOX_OUTLINE} paper="relief" flaps={flaps} anim={anim} mesh="simple" />
    </group>
  )
}

export const CAST: Member[] = [
  // front row: the small ones
  { key: 'colibri', label: 'Colibrí', row: 0, width: 0.6, height: 1.0, clips: { move: 'hover', idle: 'hover', show: 'fly' }, draw: (p) => <ColibriPinata {...p} mesh="simple" lifeSize /> },
  { key: 'monarca', label: 'Monarca', row: 0, width: 0.7, height: 1.0, clips: { move: 'flutter', idle: 'glide', show: 'perch' }, draw: (p) => <MonarcaPinata {...p} mesh="simple" /> },
  { key: 'conejo', label: 'Conejo', row: 0, width: 0.8, height: 0.95, clips: { move: 'hop', idle: 'idle', show: 'walk' }, draw: (p) => <ConejoPinata {...p} mesh="simple" /> },
  { key: 'ajolote', label: 'Ajolote', row: 0, width: 1.0, height: 0.6, clips: { move: 'walk', idle: 'idle', show: 'swim' }, draw: (p) => <AjolotePinata {...p} mesh="simple" /> },
  { key: 'gallo', label: 'Gallo', row: 0, width: 0.8, height: 1.1, clips: { move: 'walk', idle: 'idle', show: 'crow' }, draw: (p) => <GalloPinata {...p} mesh="simple" /> },
  { key: 'tortuga', label: 'Tortuga', row: 0, width: 1.1, height: 0.8, clips: { move: 'walk', idle: 'idle', show: 'hide' }, draw: (p) => <TortugaPinata {...p} mesh="simple" /> },
  // middle row
  { key: 'fox', label: 'Pretztail', row: 1, width: 1.1, height: 1.0, clips: { move: 'walk', idle: 'idle', show: 'hop' }, draw: (p) => <ZooFox {...p} /> },
  { key: 'cerdo', label: 'Cerdo', row: 1, width: 1.2, height: 1.0, clips: { move: 'walk', idle: 'idle', show: 'eat' }, draw: (p) => <CerdoPinata {...p} mesh="simple" /> },
  { key: 'carnero', label: 'Carnero', row: 1, width: 1.2, height: 1.2, clips: { move: 'walk', idle: 'idle', show: 'butt' }, draw: (p) => <CarneroPinata {...p} mesh="simple" /> },
  { key: 'cocodrilo', label: 'Cocodrilo', row: 1, width: 1.9, height: 0.7, clips: { move: 'walk', idle: 'idle', show: 'eat' }, draw: (p) => <CocodriloPinata {...p} mesh="simple" /> },
  { key: 'jaguar', label: 'Jaguar', row: 1, width: 1.8, height: 1.2, clips: { move: 'walk', idle: 'idle', show: 'attack' }, draw: (p) => <JaguarPinata {...p} /> },
  // back row: the big ones
  { key: 'burro', label: 'Burro', row: 2, width: 1.6, height: 1.6, clips: { move: 'walk', idle: 'idle', show: 'eat' }, draw: (p) => <BurroPinata {...p} mesh="simple" /> },
  { key: 'llama', label: 'Llama', row: 2, width: 1.6, height: 2.1, clips: { move: 'walk', idle: 'idle', show: 'pronk' }, draw: (p) => <LlamaPinata {...p} mesh="simple" /> },
  { key: 'caballo', label: 'Caballo', row: 2, width: 2.3, height: 2.1, clips: { move: 'walk', idle: 'idle', show: 'canter' }, draw: (p) => <CaballoPinata {...p} mesh="simple" /> },
  { key: 'vaca', label: 'Vaca', row: 2, width: 2.3, height: 1.8, clips: { move: 'walk', idle: 'idle', show: 'moo' }, draw: (p) => <VacaPinata {...p} mesh="simple" /> },
  // behind them all, the people, every variant of each: they stand taller than the big animals
  ...HUMANO_VARIANTS.map(
    (v): Member => ({
      key: v.name.split(' · ')[0]!.toLowerCase(),
      label: v.name.split(' · ')[0]!,
      row: 3,
      width: 1.5,
      height: 2.0,
      clips: { move: 'walk', idle: 'idle', show: 'wave' },
      draw: ({ at, yaw, anim }) => (
        <group position={at} rotation-y={yaw}>
          <HumanoBody variant={v.key} anim={anim} freeze={false} />
        </group>
      ),
    }),
  ),
  ...MARIACHI_VARIANTS.map(
    (v): Member => ({
      key: v.name.split(' · ')[0]!.toLowerCase(),
      label: `Mariachi ${v.name.split(' · ')[0]!}`,
      row: 3,
      width: 1.5,
      height: 2.2,
      clips: { move: 'walk', idle: 'idle', show: 'play' },
      draw: ({ at, yaw, anim }) => (
        <group position={at} rotation-y={yaw}>
          <MariachiBody variant={v.key} anim={anim} freeze={false} bare={false} />
        </group>
      ),
    }),
  ),
]
export const CAST_KEYS = CAST.map((m) => m.key)

/** the rows' depths (front nearest the camera) and the gap left between neighbours */
const ROW_Z = [2.3, 0, -2.5, -5.0] as const
const GAP = 0.7
/** everyone faces +x at rest; turned this much toward the camera, the rows read three-quarter on */
const YAW = -0.55

/** A small deterministic random sequence (so every load starts the clocks the same). */
function seeded(seed: number) {
  let t = seed >>> 0
  return () => {
    t = (t + 0x6d2b79f5) >>> 0
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

interface Spot {
  member: Member
  at: V3
  anim: AnimControls
}

/** Each row laid out left to right, centred, every member given its width plus the gap. */
function layout(): Spot[] {
  const rand = seeded(11)
  return ([0, 1, 2, 3] as const).flatMap((row) => {
    const members = CAST.filter((m) => m.row === row)
    const total = members.reduce((w, m) => w + m.width, 0) + GAP * (members.length - 1)
    let x = -total / 2
    return members.map((member) => {
      const at: V3 = [x + member.width / 2, 0, ROW_Z[row]]
      x += member.width + GAP
      const anim: AnimControls = { playing: true, speed: 1, time: rand() * 6, clip: member.clips.move, values: {}, stats: { triangles: 0, calls: 0 }, wire: false }
      return { member, at, anim }
    })
  })
}

const CAM: V3 = [1.6, 7.6, 13.8]
const TARGET: V3 = [0.4, 0.6, 0]
type Controls = ComponentRef<typeof OrbitControls>
/** where the camera goes to look at one member: in front, a little above and to the right, as far as it's big */
const closeUp = (sp: Spot): { cam: V3; target: V3 } => {
  const k = Math.max(sp.member.width, sp.member.height) * 1.5 + 1
  const target: V3 = [sp.at[0], sp.member.height * 0.45, sp.at[2]]
  return { cam: [target[0] + k * 0.45, target[1] + k * 0.35, target[2] + k], target }
}

/** the views are framed for a window this wide for its height; a narrower one backs the camera off to keep them in */
const FRAMED_ASPECT = 1.6

/** Glides the camera and the orbit's target to `goal` once each time the goal (or the window's shape) changes, then
 * leaves them to the user. */
function Glide({ goal, controls }: { goal: { cam: V3; target: V3 }; controls: React.RefObject<Controls | null> }) {
  const camera = useThree((st) => st.camera)
  const aspect = useThree((st) => st.size.width / st.size.height)
  const flying = useRef(false)
  const to = useMemo(() => {
    const target = new THREE.Vector3(...goal.target)
    const k = Math.max(1, FRAMED_ASPECT / aspect)
    return { cam: new THREE.Vector3(...goal.cam).sub(target).multiplyScalar(k).add(target), target }
  }, [goal, aspect])
  useEffect(() => void (flying.current = true), [to])
  useFrame((_, dt) => {
    const c = controls.current
    if (!flying.current || !c) return
    const k = 1 - Math.exp(-5 * Math.min(dt, 0.1))
    camera.position.lerp(to.cam, k)
    c.target.lerp(to.target, k)
    c.update()
    if (camera.position.distanceTo(to.cam) < 0.01 && c.target.distanceTo(to.target) < 0.01) flying.current = false
  })
  return null
}

/** The foxes' clocks: unlike the others, the fox model doesn't advance its own. */
function FoxClock({ anim }: { anim: AnimControls }) {
  useFrame((_, dt) => void advance(anim, dt))
  return null
}

/** Pins the name tags (plain buttons over the canvas) above their piñatas: projected every frame and moved with a
 * transform, so they follow the orbit without a React render. A tag stays dimmed until its model has arrived (they're
 * fetched one by one from the dev server's bakes), and `count` says how many have. */
function Tags({ spots, groups, tags, count }: { spots: Spot[]; groups: React.RefObject<(THREE.Group | null)[]>; tags: React.RefObject<(HTMLButtonElement | null)[]>; count: React.RefObject<HTMLSpanElement | null> }) {
  const p = useMemo(() => new THREE.Vector3(), [])
  const ready = useRef(new Set<number>())
  useFrame(({ camera, size }) => {
    spots.forEach((sp, i) => {
      const el = tags.current[i]
      if (!el) return
      if (!ready.current.has(i)) {
        let mesh = false
        groups.current[i]?.traverse((o) => void (mesh ||= o instanceof THREE.Mesh))
        if (mesh) {
          ready.current.add(i)
          el.dataset.ready = ''
          if (count.current) count.current.textContent = ready.current.size === spots.length ? '' : ` · ${ready.current.size}/${spots.length} loaded`
        }
      }
      p.set(sp.at[0], sp.member.height, sp.at[2]).project(camera)
      const x = (p.x * 0.5 + 0.5) * size.width
      const y = (0.5 - p.y * 0.5) * size.height
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`
      el.style.visibility = p.z < 1 ? 'visible' : 'hidden'
    })
  })
  return null
}

/** a model's triangles: its meshes (the body, eyes, horns, clothes…) and its instanced paper (flaps, cards, fringes) */
export interface Triangles {
  mesh: number
  flaps: number
}

/** The triangles `root` draws: what's visible, each geometry's drawn range, an instanced one once per instance. */
function trianglesOf(root: THREE.Object3D): Triangles {
  const t: Triangles = { mesh: 0, flaps: 0 }
  root.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const g = o.geometry as THREE.BufferGeometry
    const n = g.index ? g.index.count : (g.attributes.position?.count ?? 0)
    const tris = Math.floor(Math.min(n, g.drawRange.count) / 3)
    if (o instanceof THREE.InstancedMesh) t.flaps += tris * o.count
    else t.mesh += tris
  })
  return t
}

/** Counts each piñata's triangles once a second (models arrive, clips hide and show parts) and reports any change. */
function Counter({ groups, onCount }: { groups: React.RefObject<(THREE.Group | null)[]>; onCount: (t: (Triangles | null)[]) => void }) {
  const since = useRef(Infinity)
  const last = useRef('')
  useFrame((_, dt) => {
    since.current += dt
    if (since.current < 1) return
    since.current = 0
    const t = groups.current.map((g) => {
      const c = g ? trianglesOf(g) : null
      return c && c.mesh + c.flaps > 0 ? c : null
    })
    const key = JSON.stringify(t)
    if (key !== last.current) {
      last.current = key
      onCount(t)
    }
  })
  return null
}

const fmt = (n: number) => n.toLocaleString('en-US')

export interface ZooSettings {
  clip: ZooClip
  anim: boolean
  flaps: boolean
  focus?: string
}

export function ZooStage({ settings, onChange }: { settings: ZooSettings; onChange: (next: Partial<ZooSettings>) => void }) {
  const { clip, anim, flaps, focus } = settings
  const spots = useMemo(layout, [])
  useEffect(() => {
    for (const sp of spots) {
      sp.anim.playing = anim
      sp.anim.clip = sp.member.clips[clip]
    }
  }, [spots, anim, clip])
  const focused = spots.find((sp) => sp.member.key === focus)
  const goal = useMemo(() => (focused ? closeUp(focused) : { cam: CAM, target: TARGET }), [focused])
  const controls = useRef<Controls>(null)
  const groups = useRef<(THREE.Group | null)[]>([])
  const tags = useRef<(HTMLButtonElement | null)[]>([])
  const count = useRef<HTMLSpanElement>(null)
  const [triangles, setTriangles] = useState<(Triangles | null)[]>([])

  return (
    <div className={s.page}>
      <Canvas flat dpr={[1, 2]} gl={{ alpha: false }} camera={{ position: CAM, fov: 35, near: 0.05, far: 100 }}>
        <color attach="background" args={['#f4efe8']} />
        <ambientLight intensity={0.6} />
        <hemisphereLight args={['#ffffff', '#ffc8a8', 0.7]} />
        <directionalLight position={[CAM[0] + 2, CAM[1] + 4, CAM[2] + 1]} intensity={2.1} />
        {spots.map((sp, i) => (
          <group key={`${sp.member.key}-${flaps}`} ref={(g) => void (groups.current[i] = g)}>
            {sp.member.draw({ at: sp.at, yaw: YAW, cam: CAM, anim: sp.anim, flaps })}
            {sp.member.key === 'fox' && <FoxClock anim={sp.anim} />}
          </group>
        ))}
        <Tags spots={spots} groups={groups} tags={tags} count={count} />
        <Counter groups={groups} onCount={setTriangles} />
        <OrbitControls ref={controls} target={TARGET} enableDamping />
        <Glide goal={goal} controls={controls} />
      </Canvas>
      <div className={s.tags}>
        {spots.map((sp, i) => (
          <button
            key={sp.member.key}
            ref={(el) => void (tags.current[i] = el)}
            type="button"
            className={s.tag}
            aria-pressed={sp.member.key === focus}
            onClick={() => onChange({ focus: sp.member.key === focus ? undefined : sp.member.key })}
          >
            {sp.member.label}
          </button>
        ))}
      </div>
      <section className={s.panel} aria-label="Zoo settings">
        <p className={s.title}>
          {CAST.length} piñatas · {focused ? focused.member.label : 'everyone'}
          <span ref={count} className={s.muted} />
        </p>
        <Choice
          label="Clip"
          value={clip}
          options={[
            ['move', 'move'],
            ['idle', 'idle'],
            ['show', 'show'],
          ]}
          onPick={(v) => onChange({ clip: v })}
        />
        <Choice
          label="Animation"
          value={anim}
          options={[
            [true, 'on'],
            [false, 'off'],
          ]}
          onPick={(v) => onChange({ anim: v })}
        />
        <Choice
          label="Flaps"
          value={flaps}
          options={[
            [true, 'on'],
            [false, 'off'],
          ]}
          onPick={(v) => onChange({ flaps: v })}
        />
        {focused && (
          <button type="button" className={s.option} onClick={() => onChange({ focus: undefined })}>
            ← back to everyone
          </button>
        )}
        <TriangleTable spots={spots} triangles={triangles} focus={focus} onFocus={(key) => onChange({ focus: key === focus ? undefined : key })} />
      </section>
    </div>
  )
}

/** Every piñata's triangles, most first, with the total; a row flies the camera to its piñata. */
function TriangleTable({ spots, triangles, focus, onFocus }: { spots: Spot[]; triangles: (Triangles | null)[]; focus?: string; onFocus: (key: string) => void }) {
  const rows = spots
    .map((sp, i) => ({ member: sp.member, t: triangles[i] ?? null }))
    .sort((a, b) => (b.t ? b.t.mesh + b.t.flaps : -1) - (a.t ? a.t.mesh + a.t.flaps : -1))
  const sum = rows.reduce((acc, r) => ({ mesh: acc.mesh + (r.t?.mesh ?? 0), flaps: acc.flaps + (r.t?.flaps ?? 0) }), { mesh: 0, flaps: 0 })
  return (
    <details className={s.triangles} open>
      <summary>Triangles · {fmt(sum.mesh + sum.flaps)}</summary>
      <div className={s.scroll}>
        <table>
          <thead>
            <tr>
              <th scope="col">Piñata</th>
              <th scope="col">Mesh</th>
              <th scope="col">Flaps</th>
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ member, t }) => (
              <tr key={member.key} data-focused={member.key === focus || undefined} onClick={() => onFocus(member.key)}>
                <th scope="row">{member.label}</th>
                <td>{t ? fmt(t.mesh) : '…'}</td>
                <td>{t ? fmt(t.flaps) : '…'}</td>
                <td>{t ? fmt(t.mesh + t.flaps) : '…'}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">All</th>
              <td>{fmt(sum.mesh)}</td>
              <td>{fmt(sum.flaps)}</td>
              <td>{fmt(sum.mesh + sum.flaps)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </details>
  )
}

function Choice<T extends string | boolean>({ label, value, options, onPick }: { label: string; value: T; options: readonly (readonly [T, string])[]; onPick: (v: T) => void }) {
  return (
    <div className={s.row}>
      <span className={s.label}>{label}</span>
      <div className={s.options}>
        {options.map(([v, text]) => (
          <button key={String(v)} type="button" className={s.option} aria-pressed={v === value} onClick={() => onPick(v)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}
