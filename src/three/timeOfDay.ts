import { Color, Vector3, Vector4 } from 'three'
import { clamp, fract, lerp } from '../core/math'

/**
 * Time of day. `tod` is continuous (can exceed 1): fract(tod) 0 = sunrise,
 * ~0.22 midday, 0.5 sunset, 0.62 blue hour, 0.72–0.94 night, 1 = next sunrise.
 */
interface Preset {
  at: number
  zenith: string
  horizon: string
  glow: string // sun-side horizon glow
  sun: string
  sunI: number
  env: number // environment (sky light) intensity
  fog: string
  night: number // 0..1 (window lights, city lights, stars)
  exposure: number
}

const P: Preset[] = [
  { at: 0.0, zenith: '#6a98cc', horizon: '#e6dccd', glow: '#ffae5e', sun: '#ffc690', sunI: 5.2, env: 0.55, fog: '#e6cdb2', night: 0.12, exposure: 0.86 },
  { at: 0.08, zenith: '#6f8fbf', horizon: '#e9dccb', glow: '#ffd2a0', sun: '#ffe0bb', sunI: 3.8, env: 0.95, fog: '#e3d8cb', night: 0.05, exposure: 1.0 },
  { at: 0.22, zenith: '#5a86c4', horizon: '#d6e2ec', glow: '#fff0da', sun: '#fff4e4', sunI: 4.0, env: 1.0, fog: '#d9e0e4', night: 0.0, exposure: 0.95 },
  { at: 0.4, zenith: '#6283b6', horizon: '#ecd6b4', glow: '#ffcf8f', sun: '#ffd49a', sunI: 3.6, env: 0.9, fog: '#e8d4b8', night: 0.04, exposure: 1.0 },
  { at: 0.5, zenith: '#4c5f8e', horizon: '#f3a66c', glow: '#ff8a40', sun: '#ff9d55', sunI: 2.4, env: 0.7, fog: '#d9a07c', night: 0.25, exposure: 1.05 },
  { at: 0.56, zenith: '#33406a', horizon: '#c98b78', glow: '#e9744a', sun: '#ff8a4a', sunI: 0.6, env: 0.45, fog: '#8a7380', night: 0.55, exposure: 1.1 },
  { at: 0.63, zenith: '#18213d', horizon: '#4d587e', glow: '#8a5e64', sun: '#8fa2d0', sunI: 0.25, env: 0.28, fog: '#323a55', night: 0.85, exposure: 1.15 },
  { at: 0.72, zenith: '#070b17', horizon: '#1f2236', glow: '#2e2630', sun: '#b4bfdc', sunI: 0.3, env: 0.2, fog: '#191a26', night: 1.0, exposure: 1.1 },
  { at: 0.93, zenith: '#080c18', horizon: '#22253a', glow: '#2e2632', sun: '#b4bfdc', sunI: 0.3, env: 0.2, fog: '#1a1b28', night: 1.0, exposure: 1.1 },
  { at: 0.975, zenith: '#2a3558', horizon: '#9c8a96', glow: '#e09a7a', sun: '#ffb27a', sunI: 0.8, env: 0.4, fog: '#8c8090', night: 0.6, exposure: 1.1 },
  { at: 1.0, zenith: '#6a98cc', horizon: '#e6dccd', glow: '#ffae5e', sun: '#ffc690', sunI: 5.2, env: 0.55, fog: '#e6cdb2', night: 0.12, exposure: 0.86 },
]
const PC = P.map((p) => ({
  ...p,
  cz: new Color(p.zenith),
  ch: new Color(p.horizon),
  cg: new Color(p.glow),
  cs: new Color(p.sun),
  cf: new Color(p.fog),
}))

export interface SkyState {
  zenith: Color
  horizon: Color
  glow: Color
  sunColor: Color
  fog: Color
  sunI: number
  env: number
  night: number
  exposure: number
  sunDir: Vector3 // direction towards the sun (or moon at night)
  sunVisible: number
  lightDir: Vector3
}

export const sky: SkyState = {
  zenith: new Color(),
  horizon: new Color(),
  glow: new Color(),
  sunColor: new Color(),
  fog: new Color(),
  sunI: 1,
  env: 1,
  night: 0,
  exposure: 1,
  sunDir: new Vector3(),
  sunVisible: 1,
  lightDir: new Vector3(),
}

// Sunrise sits to the right of the hero view (towards +x / -z); sunset opposite.
const EAST = new Vector3(0.77, 0, -0.64).normalize()
/** the key light is art-directed: it rakes the front facade (+z) from the right while the
 *  visible sun disc sits low on the right of the hero view, as in architectural photography */
const LIGHT_EAST = new Vector3(0.62, 0, 0.78).normalize()
const SOUTH = new Vector3(0.6, 0, 0.8).normalize()
const MOON = new Vector3(-0.45, 0.75, 0.5).normalize()
const tmp = new Vector3()
const UP = new Vector3(0, 1, 0)

/** art-directed turn of the key light around the vertical (radians), set per shot by the frame driver */
export const lightYaw = { value: 0 }

export function updateSky(tod: number) {
  const f = fract(tod)
  let i = 0
  while (i < PC.length - 2 && PC[i + 1].at <= f) i++
  const a = PC[i]
  const b = PC[i + 1]
  const u = clamp((f - a.at) / (b.at - a.at))
  sky.zenith.copy(a.cz).lerp(b.cz, u)
  sky.horizon.copy(a.ch).lerp(b.ch, u)
  sky.glow.copy(a.cg).lerp(b.cg, u)
  sky.sunColor.copy(a.cs).lerp(b.cs, u)
  sky.fog.copy(a.cf).lerp(b.cf, u)
  sky.sunI = lerp(a.sunI, b.sunI, u)
  sky.env = lerp(a.env, b.env, u)
  sky.night = lerp(a.night, b.night, u)
  sky.exposure = lerp(a.exposure, b.exposure, u)

  // sun path over the day (f in [-0.02, 0.54] is daylight)
  const d = clamp((f + 0.02) / 0.56)
  const arc = Math.sin(Math.PI * d)
  const el = 0.004 + 1.0 * Math.pow(arc, 1.4) - (d <= 0 || d >= 1 ? 0.2 : 0)
  tmp.copy(EAST).multiplyScalar(Math.cos(Math.PI * d)).addScaledVector(SOUTH, 0.75 * Math.sin(Math.PI * d)).normalize()
  sky.sunDir.copy(tmp).multiplyScalar(Math.cos(el)).setY(Math.sin(el)).normalize()
  const dayness = f < 0.58 || f > 0.985 ? 1 : 0
  sky.sunVisible = dayness * clamp(1 - sky.night * 1.1)
  // light comes from the sun by day, from the moon by night; blend around dusk
  const moonMix = clamp((sky.night - 0.45) / 0.4)
  tmp.copy(LIGHT_EAST).multiplyScalar(Math.cos(Math.PI * d)).addScaledVector(SOUTH, 0.75 * Math.sin(Math.PI * d)).normalize()
  const lel = Math.max(el, 0.24)
  if (lightYaw.value) tmp.applyAxisAngle(UP, lightYaw.value)
  sky.lightDir.copy(tmp).multiplyScalar(Math.cos(lel)).setY(Math.sin(lel)).normalize().lerp(MOON, moonMix).normalize()
}

/** Shared uniforms used across custom shaders */
export const U = {
  uTime: { value: 0 },
  uNight: { value: 0 },
  uLitRatio: { value: 0.1 },
  uDayAmb: { value: new Color('#9aa4b0') },
  uActive: { value: [new Vector4(-999, 0, 0, 0), new Vector4(-999, 0, 0, 0), new Vector4(-999, 0, 0, 0), new Vector4(-999, 0, 0, 0)] },
  uCoreBoost: { value: 0 },
  uRings: { value: 0 },
  uFogColor: { value: new Color() },
}

/** `?oldlight`: the round-5 stepped light refresh, kept only for the before/after flicker probe */
/** `?r8fx`: the round-8 anti-shimmer state (no specular AA / alpha-to-coverage, stepped env refresh...), for before/after probes */
export const R8FX = typeof window !== 'undefined' && /[?&]r8fx/.test(window.location.search)
/** per-fix toggles for the probes: `?oldenv` stepped environment refresh, `?oldsh` stepped shadow refresh */
export const R8ENV = R8FX || (typeof window !== 'undefined' && /[?&]oldenv/.test(window.location.search))
export const R8SH = R8FX || (typeof window !== 'undefined' && /[?&]oldsh/.test(window.location.search))
export const OLD_LIGHT = typeof window !== 'undefined' && /[?&]oldlight/.test(window.location.search)
