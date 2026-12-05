import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import {
  BufferGeometry,
  CapsuleGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CH } from '../core/chapters'
import { clamp, smoothstep, window4 } from '../core/math'
import { state } from '../core/store'
import { B, UNIT12 } from './layout'

/**
 * Saudi figures, kept quiet and at a distance: men in a white thobe with a red-and-white shemagh
 * (or a white ghutra) held by a black agal; women in a black abaya with a hijab or niqab.
 * Smooth lathe bodies (≈1.74 m, ~7.5 heads tall) with cloth folds modelled into the hem;
 * one merged, vertex-coloured mesh per figure, poses baked (no skinning).
 */

type Pose = 'walk' | 'stand' | 'push'
type Dress = 'thobe' | 'abaya' | 'uniform'
interface Look {
  dress: Dress
  /** thobe / abaya / uniform colour */
  cloth: string
  /** headwear: shemagh (red check), ghutra (white), hijab, niqab, none */
  head: 'shemagh' | 'ghutra' | 'hijab' | 'niqab' | 'none'
  skin?: string
  trousers?: string
  apron?: boolean
}

const up = new Vector3(0, 1, 0)
function part(g: BufferGeometry, color: string | ((p: Vector3) => Color), pos: [number, number, number] = [0, 0, 0], rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1]) {
  const q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), rot[0])
  q.multiply(new Quaternion().setFromAxisAngle(up, rot[1]))
  q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), rot[2]))
  const m = new Matrix4().compose(new Vector3(...pos), q, new Vector3(...scale))
  const out = (g.index ? g.toNonIndexed() : g).applyMatrix4(m)
  const n = out.attributes.position.count
  const col = new Float32Array(n * 3)
  const fixed = typeof color === 'string' ? new Color(color) : null
  const p = new Vector3()
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(out.attributes.position as never, i)
    const c = fixed ?? (color as (p: Vector3) => Color)(p)
    col[i * 3] = c.r
    col[i * 3 + 1] = c.g
    col[i * 3 + 2] = c.b
  }
  out.setAttribute('color', new Float32BufferAttribute(col, 3))
  out.deleteAttribute('uv')
  return out
}

/** limb from a shoulder pivot, swung by `a` around x (forward is +z) */
function limb(r: number, len: number, color: string, pivot: [number, number, number], a: number, side = 0) {
  const g = new CapsuleGeometry(r, len - 2 * r, 4, 10)
  g.translate(0, -len / 2, 0)
  g.applyMatrix4(new Matrix4().makeRotationX(a).premultiply(new Matrix4().makeRotationZ(side)))
  return part(g, color, pivot)
}

/**
 * Full-length garment as a lathe: hem flare, waist, chest, shoulders, with soft vertical folds that
 * deepen toward the hem; the walking stride pushes the front of the skirt forward.
 */
function garment(profile: [number, number][], color: string, stride: number, folds = 9, depth = 0.74) {
  const pts = profile.map(([r, y]) => new Vector2(r, y))
  const g = new LatheGeometry(pts, 40)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const a = Math.atan2(z, x)
    const low = clamp(1 - y / 1.0)
    const r = 1 + Math.sin(a * folds + y * 3) * 0.035 * low * low + Math.sin(a * (folds + 4) - y * 5) * 0.012 * low
    let nz = z * r * depth
    const nx = x * r
    // stride: the hem swings forward on one side and back on the other
    if (stride) nz += stride * low * low * 0.32 * clamp(x / 0.16, -1, 1)
    p.setXYZ(i, nx, y, nz)
  }
  g.computeVertexNormals()
  return part(g, color)
}

const SHEMAGH_RED = new Color('#b8343c')
const SHEMAGH_WHITE = new Color('#efe9e2')
/** red-and-white check, fine enough to read as a pattern from a few metres */
const shemaghColor = (p: Vector3) => {
  // white ground with a fine red houndstooth-like check
  const u = Math.floor((p.x + p.z + 4) * 75)
  const v = Math.floor((p.y + 4) * 75)
  return (u + v) % 3 === 0 || (u % 2 === 0 && v % 2 === 0) ? SHEMAGH_RED : SHEMAGH_WHITE
}

export function personGeometry(pose: Pose, look: Look) {
  const skin = look.skin ?? '#9a7058'
  const parts: BufferGeometry[] = []
  const stride = pose === 'walk' ? 0.32 : pose === 'push' ? 0.2 : 0.03
  const dark = '#1b1917'

  // feet / sandals peeking under the hem
  const shoe = look.dress === 'thobe' ? '#3a2c22' : '#141312'
  parts.push(part(new RoundedBoxGeometry(0.095, 0.05, 0.25, 2, 0.022), shoe, [0.085, 0.025, stride * 0.38 + 0.03]))
  parts.push(part(new RoundedBoxGeometry(0.095, 0.05, 0.25, 2, 0.022), shoe, [-0.085, 0.025, -stride * 0.38 + 0.03]))

  if (look.dress === 'uniform') {
    // trousers + tunic for staff
    const tr = look.trousers ?? '#2b2825'
    parts.push(limb(0.07, 0.84, tr, [0.092, 0.88, 0], stride))
    parts.push(limb(0.07, 0.84, tr, [-0.092, 0.88, 0], -stride))
    parts.push(garment([[0.0, 0.7], [0.2, 0.7], [0.205, 0.82], [0.185, 1.0], [0.2, 1.22], [0.21, 1.38], [0.17, 1.46], [0.07, 1.5], [0.0, 1.5]], look.cloth, 0, 7, 0.68))
  } else {
    // thobe: straight, a touch fuller at the hem; abaya: wider flowing hem and sleeves
    const ab = look.dress === 'abaya'
    const prof: [number, number][] = ab
      ? [[0.0, 0.05], [0.27, 0.05], [0.25, 0.3], [0.215, 0.7], [0.19, 0.98], [0.2, 1.2], [0.205, 1.36], [0.165, 1.45], [0.07, 1.49], [0.0, 1.49]]
      : [[0.0, 0.07], [0.215, 0.07], [0.205, 0.4], [0.19, 0.8], [0.18, 1.0], [0.195, 1.22], [0.205, 1.37], [0.165, 1.46], [0.065, 1.5], [0.0, 1.5]]
    parts.push(garment(prof, look.cloth, stride, ab ? 11 : 8, 0.72))
    if (!ab) {
      // thobe collar and front placket buttons
      parts.push(part(new CapsuleGeometry(0.058, 0.03, 3, 12), look.cloth, [0, 1.5, 0.0], [0, 0, 0], [1, 1, 0.95]))
    }
  }
  if (look.apron) parts.push(part(new RoundedBoxGeometry(0.3, 0.55, 0.02, 2, 0.01), '#d9d2c6', [0, 1.0, 0.15]))

  // arms: sleeves in the garment colour, hands in skin (abaya sleeves are wide)
  const armA = pose === 'push' ? -1.15 : -stride * 0.85
  const armB = pose === 'push' ? -1.15 : stride * 0.85
  const sr = look.dress === 'abaya' ? 0.06 : 0.047
  parts.push(limb(sr, 0.56, look.cloth, [0.205, 1.43, 0], armA, 0.045))
  parts.push(limb(sr, 0.56, look.cloth, [-0.205, 1.43, 0], armB, -0.045))
  const hand = (a: number, side: number) => {
    const d = new Vector3(0, -0.575, 0).applyMatrix4(new Matrix4().makeRotationX(a).premultiply(new Matrix4().makeRotationZ(side)))
    return part(new SphereGeometry(0.036, 10, 8), skin, [side > 0 ? 0.205 + d.x : -0.205 + d.x, 1.43 + d.y, d.z], [0, 0, 0], [0.85, 1.15, 0.7])
  }
  parts.push(hand(armA, 0.045))
  parts.push(hand(armB, -0.045))

  // neck, head (slightly egg-shaped), face forward (+z)
  parts.push(part(new CapsuleGeometry(0.05, 0.05, 2, 10), skin, [0, 1.53, 0.01]))
  const veiled = look.head === 'niqab'
  parts.push(part(new SphereGeometry(0.1, 20, 16), veiled ? dark : skin, [0, 1.65, 0.02], [0, 0, 0], [0.86, 1.1, 0.98]))

  if (look.head === 'shemagh' || look.head === 'ghutra') {
    const cloth = look.head === 'shemagh' ? shemaghColor : '#f3f0ea'
    // cloth over the crown, open at the face, falling over the shoulders and down the back
    parts.push(part(new SphereGeometry(0.118, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.62), cloth, [0, 1.665, -0.012], [-0.15, 0, 0], [0.98, 1.08, 1.02]))
    parts.push(part(new LatheGeometry([new Vector2(0.11, 0), new Vector2(0.17, -0.18), new Vector2(0.215, -0.3), new Vector2(0.0, -0.3)].map((v) => v), 28, Math.PI * 0.62, Math.PI * 0.76), cloth, [0, 1.69, -0.015], [0, 0, 0], [1, 1, 0.85]))
    // the two front tails over the chest
    parts.push(part(new CapsuleGeometry(0.03, 0.2, 3, 10), cloth, [0.115, 1.45, 0.07], [0.18, 0, 0.12], [1.3, 1, 0.45]))
    parts.push(part(new CapsuleGeometry(0.03, 0.2, 3, 10), cloth, [-0.115, 1.45, 0.07], [0.18, 0, -0.12], [1.3, 1, 0.45]))
    // trimmed beard and moustache
    parts.push(part(new SphereGeometry(0.101, 20, 12, Math.PI * 0.2, Math.PI * 0.6, Math.PI * 0.56, Math.PI * 0.3), '#241b16', [0, 1.65, 0.026], [0, 0, 0], [0.87, 1.1, 0.99]))
    // black agal: a doubled cord ring on the crown
    parts.push(part(new TorusGeometry(0.098, 0.012, 6, 28), '#121110', [0, 1.725, -0.012], [Math.PI / 2 + 0.16, 0, 0], [1, 1.05, 1]))
    parts.push(part(new TorusGeometry(0.095, 0.011, 6, 28), '#121110', [0, 1.748, -0.018], [Math.PI / 2 + 0.16, 0, 0], [1, 1.05, 1]))
  } else if (look.head === 'hijab' || look.head === 'niqab') {
    const c = look.dress === 'uniform' ? '#2a2724' : dark
    parts.push(part(new SphereGeometry(0.118, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.72), c, [0, 1.655, -0.012], [-0.12, 0, 0], [0.97, 1.1, 1.02]))
    // drape around the neck and onto the shoulders
    parts.push(part(new LatheGeometry([new Vector2(0.1, 0.06), new Vector2(0.12, -0.06), new Vector2(0.2, -0.16), new Vector2(0.0, -0.17)], 28), c, [0, 1.55, 0], [0, 0, 0], [1, 1, 0.82]))
  }
  const g = mergeGeometries(parts)!
  g.computeVertexNormals()
  return g
}

function suitcaseGeometry() {
  const parts: BufferGeometry[] = []
  parts.push(part(new RoundedBoxGeometry(0.4, 0.58, 0.24, 3, 0.04), '#3a3632', [0, 0.36, 0]))
  parts.push(part(new RoundedBoxGeometry(0.02, 0.42, 0.02, 1, 0.008), '#8f8a84', [0.08, 0.86, -0.08]))
  parts.push(part(new RoundedBoxGeometry(0.02, 0.42, 0.02, 1, 0.008), '#8f8a84', [-0.08, 0.86, -0.08]))
  parts.push(part(new RoundedBoxGeometry(0.2, 0.03, 0.03, 1, 0.012), '#2a2826', [0, 1.07, -0.08]))
  for (const x of [-0.15, 0.15]) parts.push(part(new SphereGeometry(0.03, 8, 6), '#141312', [x, 0.04, 0.08]))
  const g = mergeGeometries(parts)!
  g.computeVertexNormals()
  return g
}

let matCache: MeshStandardMaterial | null = null
// cloth: matte, a little sheen from the environment (white cotton and black crepe both read)
const personMat = () => (matCache ??= new MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, envMapIntensity: 0.75 }))

// figures only hold up at a distance: up close they read as mannequins, so they step out of frame
const NEAR_HIDE = 6.5
const _wp = new Vector3()

function Figure({ pose, look, suitcase = false, ...props }: { pose: Pose; look: Look; suitcase?: boolean; position?: [number, number, number]; rotation?: [number, number, number] }) {
  const geo = useMemo(() => personGeometry(pose, look), [pose, look])
  const sc = useMemo(() => (suitcase ? suitcaseGeometry() : null), [suitcase])
  const self = useRef<Group>(null)
  useFrame(({ camera }) => {
    const g = self.current
    if (!g || LINEUP) return
    g.getWorldPosition(_wp)
    _wp.y += 1.1
    g.visible = _wp.distanceTo(camera.position) > NEAR_HIDE
  })
  return (
    <group ref={self} {...props}>
      <mesh geometry={geo} material={personMat()} castShadow />
      {sc && <mesh geometry={sc} material={personMat()} position={[0.3, 0, -0.42]} rotation-x={0.3} castShadow />}
    </group>
  )
}

const GUEST: Look = { dress: 'thobe', cloth: '#f1eee8', head: 'shemagh' }
const GUEST_W: Look = { dress: 'abaya', cloth: '#191715', head: 'niqab' }
const GUEST_W2: Look = { dress: 'abaya', cloth: '#1d1a18', head: 'hijab', skin: '#b08068' }
const HOST: Look = { dress: 'thobe', cloth: '#f4f2ee', head: 'ghutra', skin: '#8f664f' }
export const CLEANER: Look = { dress: 'uniform', cloth: '#5b5f5c', head: 'hijab', trousers: '#2b2b2a', apron: true, skin: '#8a6a52' }

/** debug: a line-up of every figure for close inspection */
const LINEUP = typeof window !== 'undefined' && /[?&]lineup/.test(window.location.search)

/** Arrivals on the forecourt (hero) and the guest walking to Unit 12 (access) */
export function People() {
  const arrive = useRef<Group>(null)
  const pair = useRef<Group>(null)
  const corridor = useRef<Group>(null)
  useFrame(() => {
    const s = state.s
    const t = state.heroClock
    // forecourt: a guest walks from the drop-off to the entrance, on a slow loop
    if (arrive.current) {
      const k = ((t * 0.045) % 1 + 1) % 1
      arrive.current.position.set(3.2 - k * 1.6, 0, 22 - k * 9)
      arrive.current.visible = s < CH.channels + 0.1 && k < 0.92
    }
    if (pair.current) {
      const k = ((t * 0.03 + 0.4) % 1 + 1) % 1
      pair.current.position.set(-17 + k * 6, 0, 19.5)
      pair.current.visible = s < CH.channels + 0.1
    }
    // corridor: the guest arrives at Unit 12 once the code is active
    if (corridor.current) {
      const a = s - CH.access
      const vis = window4(a, 0.48, 0.52, 1.02, 1.08)
      const walk = clamp(smoothstep(0.5, 0.7, a))
      corridor.current.visible = vis > 0.02
      corridor.current.position.set(-9.6 + walk * 3.35, UNIT12.y0, 3.25 + walk * 0.25)
      corridor.current.rotation.y = walk > 0.98 ? 0.35 : Math.PI / 2
    }
  })
  return (
    <group>
      <group ref={arrive} rotation-y={Math.PI + 0.17}>
        <Figure pose="walk" look={GUEST} suitcase />
      </group>
      <group ref={pair} rotation-y={Math.PI / 2}>
        <Figure pose="walk" look={GUEST_W} position={[0, 0, 0]} />
        <Figure pose="walk" look={GUEST_W2} position={[0.66, 0, -0.12]} />
      </group>
      {/* a host at the entrance canopy */}
      <Figure pose="stand" look={HOST} position={[2.6, 0, B.winZ + 2.2]} rotation={[0, 0.5, 0]} />
      <group ref={corridor}>
        <Figure pose="walk" look={GUEST} suitcase />
      </group>
      {LINEUP && (
        <group position={[8, 0, 27]}>
          {[GUEST, HOST, GUEST_W, GUEST_W2, CLEANER].map((l, i) => (
            <Figure key={i} pose={i % 2 ? 'stand' : 'walk'} look={l} position={[i * 0.9, 0, 0]} rotation={[0, i === 4 ? 0.6 : 0.25, 0]} />
          ))}
        </group>
      )}
    </group>
  )
}

/** the housekeeper who pushes a cart (service room) */
export function Cleaner(props: { position?: [number, number, number]; rotation?: [number, number, number] }) {
  return <Figure pose="push" look={CLEANER} {...props} />
}
