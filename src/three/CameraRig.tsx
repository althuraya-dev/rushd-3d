import { useFrame, useThree } from '@react-three/fiber'
import { useMemo } from 'react'
import { PerspectiveCamera, Vector3 } from 'three'
import { CH } from '../core/chapters'
import { clamp, damp, hermite, lerp } from '../core/math'
import { state } from '../core/store'
import { R8FX } from './timeOfDay'

type V = [number, number, number]
interface KF {
  s: number
  p: V
  t: V
  fov: number
  /** camera rests at this key (velocity 0) */
  hold?: boolean
  /** exterior shot: mobile pulls back */
  ext?: boolean
  /** explicit mobile override */
  mp?: V
  mt?: V
  mfov?: number
}

const c = CH
/**
 * One continuous camera path through the property. `s` is chapter index + local progress.
 * Exterior → Lobby (channels) → glass lift up the slot atrium → corridor & door (access) → Unit 12 (journey)
 * → balcony → night tower → core reveal → office (money) → shaft down → service room
 * → back up to the lobby and out of the entrance → drone climb (network) → rooftop (analytics, FAQ) → final pull-back.
 */
export const KEYS: KF[] = [
  { s: c.hero + 0.0, p: [-43, 4.6, 133], t: [19, 29.5, 6], fov: 36, hold: true, ext: true, mp: [-22, 4.2, 122], mt: [-4, 29, 0], mfov: 56 },
  { s: c.hero + 0.45, p: [-39, 4.7, 124], t: [18, 29, 6], fov: 36, ext: true, mp: [-20, 4.4, 114], mt: [-4, 28.5, 0], mfov: 56 },
  // the problem today: the camera settles on the facade and the lobby while the noise of scattered tools
  // surrounds the building, then resolves into Rushd's order
  { s: c.problem + 0.22, p: [-56, 11, 122], t: [26, 25, 4], fov: 40, hold: true, ext: true, mp: [-14, 7, 104], mt: [-2, 22, 0], mfov: 58 },
  { s: c.problem + 0.88, p: [-54, 10, 117], t: [25, 24, 4], fov: 40, hold: true, ext: true, mp: [-10, 6, 92], mt: [-2, 19, 0], mfov: 58 },
  // who it's for: a quiet street-level view of the forecourt, guests arriving at the entrance
  { s: c.audience + 0.3, p: [-27, 3.2, 64], t: [8, 6.5, 8], fov: 40, hold: true, ext: true, mp: [-20, 3.6, 74], mt: [2, 8, 8], mfov: 60 },
  { s: c.audience + 0.9, p: [-22, 3.0, 58], t: [8, 6.5, 6], fov: 40, hold: true, ext: true, mp: [-16, 3.4, 68], mt: [2, 8, 6], mfov: 60 },
  { s: c.channels + 0.0, p: [9, 3.4, 44], t: [1, 4.6, 0], fov: 46, ext: true, mp: [4, 3.6, 52], mt: [0, 5, 0], mfov: 60 },
  { s: c.channels + 0.14, p: [0.3, 2.1, 15], t: [0.6, 2.6, 0], fov: 52 },
  { s: c.channels + 0.32, p: [11, 2.6, 1.6], t: [-2, 3.6, 4.6], fov: 56, hold: true, mp: [12.5, 2.8, 0.5], mt: [-2, 3.8, 4.4], mfov: 70 },
  { s: c.channels + 0.7, p: [11.6, 3.4, 0.2], t: [-1, 4.2, 4.0], fov: 56, hold: true, mp: [12.8, 3.4, -0.5], mt: [-1, 4.2, 4.0], mfov: 70 },
  // glass-lift ride up the atrium behind the slot curtain wall: the property and the city drop away outside
  { s: c.access + 0.06, p: [1.0, 3.1, 5.7], t: [0.5, 5.0, 30], fov: 58 },
  { s: c.access + 0.16, p: [0.1, 12.5, 5.9], t: [0.2, 11.5, 40], fov: 56 },
  { s: c.access + 0.26, p: [-0.1, 24.6, 5.9], t: [-0.6, 22.8, 40], fov: 56 },
  { s: c.access + 0.34, p: [0.2, 25.95, 5.2], t: [-3, 25.8, 2.2], fov: 56 },
  { s: c.access + 0.42, p: [-1.6, 26.05, 3.0], t: [-6, 25.9, 3.4], fov: 55, hold: true },
  { s: c.access + 0.58, p: [-3.9, 26.0, 2.55], t: [-5.2, 25.5, 4.3], fov: 50, hold: true },
  { s: c.access + 0.74, p: [-4.72, 25.9, 3.4], t: [-4.95, 25.6, 4.25], fov: 46, hold: true },
  { s: c.access + 0.88, p: [-4.9, 25.95, 3.6], t: [-5.05, 25.7, 4.3], fov: 48 },
  { s: c.unit + 0.0, p: [-5.2, 26.0, 4.7], t: [-5.0, 25.9, 8.5], fov: 56 },
  { s: c.unit + 0.12, p: [-5.7, 26.05, 5.15], t: [-3.5, 25.8, 7.4], fov: 58, hold: true },
  { s: c.unit + 0.3, p: [-4.3, 26.1, 8.4], t: [-8.8, 25.3, 6.2], fov: 58, hold: true },
  { s: c.unit + 0.46, p: [-4.0, 26.15, 8.3], t: [-6.0, 25.4, 4.4], fov: 58, hold: true },
  { s: c.unit + 0.66, p: [-3.8, 26.2, 8.5], t: [-6.8, 25.3, 5.0], fov: 58, hold: true },
  { s: c.unit + 0.86, p: [-6.6, 26.0, 6.0], t: [-5.0, 25.8, 9.5], fov: 58, hold: true },
  { s: c.unit + 1.0, p: [-5.3, 26.1, 10.0], t: [-5.0, 26.6, 16], fov: 55 },
  { s: c.night + 0.2, p: [-6, 30, 34], t: [-1, 29, 0], fov: 46, ext: true },
  { s: c.night + 0.5, p: [-12, 26, 66], t: [8, 38, 0], fov: 46, hold: true, ext: true, mp: [3, 28, 84], mt: [0, 33, 0], mfov: 56 },
  { s: c.night + 0.92, p: [-10, 27, 61], t: [8.5, 38.5, 0], fov: 46, hold: true, ext: true, mp: [4, 29, 80], mt: [0, 33.5, 0], mfov: 56 },
  // anywhere, anytime: the owner's phone rises over the sleeping city, the lit tower defocused behind it
  { s: c.mobile + 0.35, p: [-26, 25, 90], t: [3, 32, 0], fov: 38, hold: true, ext: true, mp: [-4, 22, 84], mt: [0, 33, 0], mfov: 56 },
  { s: c.mobile + 0.9, p: [-30, 24, 86], t: [3, 32.5, 0], fov: 38, hold: true, ext: true, mp: [-6, 21, 80], mt: [0, 33.5, 0], mfov: 56 },
  { s: c.core + 0.45, p: [-48, 66, 112], t: [24, 27, 2], fov: 40, hold: true, ext: true, mp: [-60, 74, 140], mt: [0, 30, 0], mfov: 54 },
  { s: c.core + 0.9, p: [-22, 74, 124], t: [25, 26, 2], fov: 40, hold: true, ext: true, mp: [-30, 82, 150], mt: [0, 29, 0], mfov: 54 },
  { s: c.money + 0.22, p: [5, 6.5, 34], t: [4, 5, 0], fov: 46, ext: true },
  { s: c.money + 0.38, p: [5, 5.2, 3.5], t: [7, 4.6, -6], fov: 50 },
  { s: c.money + 0.55, p: [7.0, 5.0, -4.6], t: [7.8, 4.2, -7.0], fov: 46, hold: true, mp: [7.0, 5.2, -4.2], mt: [7.8, 4.2, -7.0], mfov: 62 },
  { s: c.money + 0.92, p: [7.5, 4.85, -5.2], t: [8.0, 4.2, -7.1], fov: 42, hold: true, mp: [7.5, 5.0, -4.7], mt: [8.0, 4.2, -7.1], mfov: 58 },
  { s: c.services + 0.1, p: [0.25, 4.0, 0.1], t: [6, -1.2, -1.6], fov: 58 },
  { s: c.services + 0.22, p: [0.3, -2.0, 0], t: [6, -2.6, -2], fov: 58 },
  { s: c.services + 0.36, p: [4.5, -2.1, 0.8], t: [10, -2.8, -4.5], fov: 56, hold: true, mfov: 70 },
  { s: c.services + 0.92, p: [5.4, -2.15, 0.2], t: [11.5, -2.7, -5.5], fov: 54, hold: true, mfov: 68 },
  // back up into the lobby, out through the entrance, then a drone climb that turns back onto the tower
  { s: c.network + 0.04, p: [0.6, -1.6, 0.3], t: [0.4, 2.0, 8], fov: 58 },
  { s: c.network + 0.1, p: [0.5, 1.5, 1.0], t: [0.4, 2.8, 20], fov: 56 },
  { s: c.network + 0.16, p: [0.7, 2.6, 6.5], t: [0.8, 3.6, 40], fov: 54 },
  { s: c.network + 0.24, p: [0.8, 3.1, 19], t: [3, 8, 70], fov: 52 },
  { s: c.network + 0.32, p: [18, 14, 52], t: [40, 22, 62], fov: 50 },
  { s: c.network + 0.4, p: [60, 62, 112], t: [20, 20, 20], fov: 46 },
  { s: c.network + 0.5, p: [110, 150, 190], t: [0, 12, -30], fov: 42, hold: true, ext: true, mp: [140, 190, 250], mt: [0, 15, -20], mfov: 56 },
  { s: c.network + 0.92, p: [150, 140, 150], t: [0, 12, -30], fov: 42, hold: true, ext: true, mp: [190, 180, 200], mt: [0, 15, -20], mfov: 56 },
  // champions: back over the forecourt, the tower in front of the Riyadh skyline (Kingdom Centre, Al Faisaliah)
  { s: c.champions + 0.3, p: [-130, 52, 118], t: [80, 30, -40], fov: 40, hold: true, ext: true, mp: [-150, 64, 150], mt: [10, 34, -10], mfov: 56 },
  { s: c.champions + 0.9, p: [-136, 55, 106], t: [82, 31, -46], fov: 40, hold: true, ext: true, mp: [-156, 66, 140], mt: [10, 35, -16], mfov: 56 },
  { s: c.analytics + 0.2, p: [-58, 84, -30], t: [10, 46, 20], fov: 46, ext: true },
  { s: c.analytics + 0.42, p: [-44, 72, -8], t: [30, 47, 40], fov: 48, hold: true, mp: [-66, 80, -44], mt: [6, 52, 10], mfov: 60 },
  { s: c.analytics + 0.92, p: [-42, 71, -4], t: [30, 47, 42], fov: 48, hold: true, mp: [-64, 79, -40], mt: [6, 52, 12], mfov: 60 },
  { s: c.faq + 0.3, p: [-40, 68, 2], t: [32, 38, 46], fov: 48, hold: true, mp: [-48, 80, -10], mt: [6, 44, 20], mfov: 62 },
  { s: c.faq + 0.9, p: [-46, 64, 26], t: [34, 34, 40], fov: 48, hold: true, mp: [-52, 76, 6], mt: [6, 42, 22], mfov: 62 },
  { s: c.final + 0.35, p: [-62, 52, 140], t: [30, 24, 0], fov: 40, hold: true, ext: true, mp: [-66, 54, 150], mt: [2, 32, 0], mfov: 54 },
  { s: c.final + 1.0, p: [-78, 58, 166], t: [34, 25, 0], fov: 40, hold: true, ext: true, mp: [-80, 62, 172], mt: [2, 32, 0], mfov: 54 },
]

// Interiors: no ultra-wide distortion on desktop. Indoor keys are capped at a 48° vertical field
// (≈27 mm full-frame equivalent); phones keep their wider framing.
for (const k of KEYS) {
  if (!k.ext && k.fov > 48) {
    k.mfov ??= k.fov + 10
    k.fov = 48
  }
}

/** time of day track (continuous, see timeOfDay.ts) */
const TOD: [number, number][] = [
  [0, 0.0],
  [0.6, 0.02],
  [c.problem + 0.2, 0.03],
  [c.problem + 0.9, 0.06],
  [c.channels, 0.08],
  [c.access, 0.2],
  [c.unit, 0.4],
  [c.unit + 0.28, 0.8],
  [c.unit + 0.4, 1.0],
  [c.unit + 0.5, 1.12],
  [c.night, 1.3],
  [c.night + 0.45, 1.76],
  [c.mobile, 1.77],
  [c.core, 1.8],
  [c.money, 1.82],
  [c.services, 1.86],
  [c.network, 1.92],
  [c.network + 0.35, 2.0],
  [c.network + 0.6, 2.12],
  [c.analytics + 0.3, 2.38],
  [c.analytics + 0.8, 2.44],
  [c.faq + 0.5, 2.5],
  [c.final + 0.2, 2.57],
  [c.final + 1.0, 2.6],
]

export function todAt(s: number) {
  if (s <= TOD[0][0]) return TOD[0][1]
  for (let i = 0; i < TOD.length - 1; i++) {
    const [s0, v0] = TOD[i]
    const [s1, v1] = TOD[i + 1]
    if (s <= s1) return lerp(v0, v1, clamp((s - s0) / (s1 - s0)))
  }
  return TOD[TOD.length - 1][1]
}

const tmpA = new Vector3()

function kp(k: KF, which: 'p' | 't'): Vector3 {
  if (state.mobile) {
    if (which === 'p' && k.mp) return tmpA.set(...k.mp).clone()
    if (which === 't' && k.mt) return tmpA.set(...k.mt).clone()
    if (which === 'p' && k.ext) {
      // pull exterior shots back toward their target
      const p = new Vector3(...k.p)
      const t = new Vector3(...k.t)
      return t.clone().add(p.sub(t).multiplyScalar(1.25))
    }
  }
  return new Vector3(...(which === 'p' ? k.p : k.t))
}
const kfov = (k: KF) => (state.mobile ? (k.mfov ?? k.fov + 10) : k.fov)

/** centripetal-ish Catmull-Rom with tension 0.5 */
function catmull(p0: Vector3, p1: Vector3, p2: Vector3, p3: Vector3, u: number, out: Vector3) {
  const u2 = u * u
  const u3 = u2 * u
  out.set(0, 0, 0)
  out.addScaledVector(p0, -0.5 * u3 + u2 - 0.5 * u)
  out.addScaledVector(p1, 1.5 * u3 - 2.5 * u2 + 1)
  out.addScaledVector(p2, -1.5 * u3 + 2 * u2 + 0.5 * u)
  out.addScaledVector(p3, 0.5 * u3 - 0.5 * u2)
  return out
}

export function CameraRig() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const size = useThree((s) => s.size)
  const pts = useMemo(() => ({ P: KEYS.map((k) => kp(k, 'p')), T: KEYS.map((k) => kp(k, 't')) }), [])
  const pos = useMemo(() => new Vector3(), [])
  const tgt = useMemo(() => new Vector3(), [])
  const drift = useMemo(() => ({ x: 0, y: 0 }), [])

  useFrame((_, dt) => {
    const d = Math.min(dt, 0.1)
    // follow the scroll with a soft, physical lag
    const gap = Math.abs(state.scrollS - state.s)
    state.s = state.dbgS ?? damp(state.s, state.scrollS, gap > 1.5 ? 2.4 : 3.4, d)
    state.fast = gap > 0.35
    const s = state.s
    let i = 0
    while (i < KEYS.length - 2 && KEYS[i + 1].s <= s) i++
    const a = KEYS[i]
    const b = KEYS[i + 1]
    const u0 = clamp((s - a.s) / (b.s - a.s))
    const u = hermite(u0, a.hold ? 0 : 1, b.hold ? 0 : 1)
    const P = pts.P
    const T = pts.T
    const im = Math.max(0, i - 1)
    const ip = Math.min(KEYS.length - 1, i + 2)
    catmull(P[im], P[i], P[i + 1], P[ip], u, pos)
    catmull(T[im], T[i], T[i + 1], T[ip], u, tgt)
    const fov = lerp(kfov(a), kfov(b), u)

    // subtle pointer parallax + breathing (scaled by how "exterior" the shot is)
    const ext = (a.ext ? 1 : 0) * (1 - u) + (b.ext ? 1 : 0) * u
    drift.x = damp(drift.x, state.pointer.x, 2, d)
    drift.y = damp(drift.y, state.pointer.y, 2, d)
    const amp = state.reducedMotion ? 0 : state.mobile ? 0.3 : 1
    pos.x += drift.x * 1.6 * ext * amp
    pos.y += (drift.y * 0.8 + Math.sin(state.time * 0.35) * 0.25) * ext * amp

    camera.position.copy(pos)
    camera.lookAt(tgt)
    // portrait screens need a wider vertical field to keep the composition
    const portrait = size.width / size.height < 0.75 ? 1.12 : 1
    // Exterior / drone shots push the near plane out with altitude: with a fixed 15 cm near plane the
    // depth buffer could not separate surfaces a centimetre apart 250 m away (water over sand, glow
    // decals over paving), which flickered as the camera moved. Interiors keep 15 cm.
    // (the rooftop shots are not flagged exterior but look down from 60-80 m: altitude alone decides there)
    const nearFar = clamp((pos.y - 3) * 0.02, 0.15, 3)
    const near = R8FX ? 0.15 : lerp(0.15, nearFar, Math.max(ext, clamp((pos.y - 30) / 10)))
    if (Math.abs(camera.fov - fov * portrait) > 0.01 || Math.abs(camera.near - near) > 0.002) {
      camera.fov = fov * portrait
      camera.near = near
      camera.updateProjectionMatrix()
    }
  }, -2)
  return null
}
