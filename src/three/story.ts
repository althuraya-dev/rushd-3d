import { CH } from '../core/chapters'
import { clamp, smoothstep, window4 } from '../core/math'

/**
 * Story timing shared by the 3D world and the in-world labels.
 * Everything is a pure function of the chapter position `s` and time `t`.
 */

// ---------------- hero: one booking triggers a chain (time-based loop)
export const HERO_EVENTS = ['l.booking12', 'l.confirmed', 'l.welcome', 'l.code', 'l.payment', 'l.cleaning']
const HERO_STEP = 2.2
const HERO_PERIOD = HERO_STEP * (HERO_EVENTS.length + 1)

export function heroCycle(t: number) {
  const tt = Math.max(0, t - 1.2) % HERO_PERIOD
  const idx = Math.floor(tt / HERO_STEP)
  const lt = (tt - idx * HERO_STEP) / HERO_STEP
  return { idx, lt, tt }
}
/** visibility of hero event label i */
export function heroEventVis(s: number, t: number, i: number) {
  const { idx, lt } = heroCycle(t)
  const chapterVis = 1 - smoothstep(0.35, 0.7, s)
  if (idx !== i) return 0
  const fadeIn = i === 0 ? smoothstep(0.32, 0.45, lt) : smoothstep(0.0, 0.12, lt)
  const fadeOut = i === HERO_EVENTS.length - 1 ? 1 - smoothstep(0.85, 1.0, lt) : 1 - smoothstep(0.9, 1.0, lt)
  return fadeIn * fadeOut * chapterVis
}
/** where the hero signal enters the frame: the booking channel it comes from */
export function heroSourceVis(s: number, t: number) {
  const { idx, lt } = heroCycle(t)
  const chapterVis = 1 - smoothstep(0.3, 0.6, s)
  if (idx === 0) return smoothstep(0.0, 0.15, lt) * chapterVis
  if (idx === 1) return (1 - smoothstep(0.75, 1.0, lt)) * chapterVis
  return 0
}
/** signal line draw (0..1) and highlight amount for unit 12 in the hero */
export function heroSignal(s: number, t: number) {
  const { idx, lt, tt } = heroCycle(t)
  const chapterVis = 1 - smoothstep(0.4, 0.8, s)
  const draw = idx === 0 ? smoothstep(0.0, 0.4, lt) : idx < HERO_EVENTS.length ? 1 : 1 - smoothstep(0.0, 0.5, lt)
  const fade = idx < HERO_EVENTS.length ? 1 : 1 - smoothstep(0.2, 0.9, lt)
  const highlight = (idx === 0 ? smoothstep(0.35, 0.5, lt) : idx < HERO_EVENTS.length ? 1 : 1 - smoothstep(0.0, 0.6, lt)) * chapterVis
  return { draw, alpha: fade * chapterVis, highlight, tt }
}

// ---------------- channels (lobby)
export const channelsIn = (s: number) => window4(s - CH.channels, 0.12, 0.3, 0.62, 0.72)
export const channelsOut = (s: number) => window4(s - CH.channels, 0.6, 0.72, 0.96, 1.06)
export const coreBoost = (s: number) =>
  Math.max(window4(s - CH.channels, 0.1, 0.3, 0.9, 1.1), window4(s - CH.core, 0.0, 0.3, 0.85, 1.05) * 1.2, window4(s - CH.night, 0.2, 0.5, 1.0, 1.2) * 0.4)

// ---------------- access + unit lifecycle (scroll-driven)
export function unitState(s: number) {
  const a = s - CH.access // 0..1 in access chapter
  const u = s - CH.unit // 0..1 in unit chapter
  const codeShown = smoothstep(0.44, 0.5, a) * (1 - smoothstep(0.38, 0.42, u))
  const unlocked = smoothstep(0.76, 0.8, a) * (1 - smoothstep(0.38, 0.42, u))
  const expired = smoothstep(0.4, 0.44, u) * (1 - smoothstep(0.82, 0.9, u))
  // door: opens as the guest enters, closes inside, opens for cleaning, closes when ready
  const door = Math.max(window4(a, 0.8, 0.92, 1.1, 1.18), window4(u, 0.5, 0.56, 0.78, 0.84))
  const roomLights = Math.max(smoothstep(0.85, 1.0, a), 0) * (1 - smoothstep(0.38, 0.42, u)) // warm stay lighting
  const cleaningLights = window4(u, 0.5, 0.55, 0.78, 0.84)
  const readyLights = smoothstep(0.8, 0.88, u)
  const tvOn = window4(u, -0.1, 0.0, 0.3, 0.34)
  const suitcase = window4(u, -0.05, 0.02, 0.38, 0.4)
  const cart = window4(u, 0.52, 0.56, 0.8, 0.84)
  const flash = Math.max(0, 1 - Math.abs(u - 0.7) * 60) + Math.max(0, 1 - Math.abs(u - 0.725) * 60)
  const bedMessy = window4(u, 0.18, 0.24, 0.6, 0.66)
  const slide = smoothstep(0.85, 0.93, u) // balcony sliding door opens at the end
  const lockLed: 'off' | 'code' | 'open' | 'expired' =
    expired > 0.5 ? 'expired' : unlocked > 0.5 ? 'open' : codeShown > 0.5 ? 'code' : 'off'
  return { a, u, codeShown, unlocked, expired, door, roomLights, cleaningLights, readyLights, tvOn, suitcase, cart, flash, bedMessy, slide, lockLed }
}

/** index (0..9) of the current journey step for the timeline UI, -1 when hidden */
export function journeyStep(s: number) {
  const a = s - CH.access
  const u = s - CH.unit
  if (a < 0.15 || u > 1.0) return -1
  if (a < 0.32) return 0
  if (a < 0.44) return 1
  if (a < 0.56) return 2
  if (a < 0.66) return 3
  if (a < 1.0) return 4
  if (u < 0.38) return 5
  if (u < 0.5) return 6
  if (u < 0.64) return 7
  if (u < 0.8) return 8
  return 9
}

// ---------------- money / services
export const moneyStep = (s: number) => {
  const l = s - CH.money
  if (l < 0.3) return 0
  if (l < 0.42) return 1
  if (l < 0.54) return 2
  if (l < 0.66) return 3
  return 4
}
export const serviceStep = (s: number) => {
  const l = s - CH.services
  return clamp(Math.floor((l - 0.3) / 0.095), -1, 6)
}

// ---------------- night: cycling events on the tower
export const NIGHT_SLOTS = [
  { unit: 'upperL', keys: ['l.n1', 'l.n5'], side: -1 },
  { unit: 'loft3', keys: ['l.n2', 'l.n6'], side: 1 },
  { unit: 'studio5', keys: ['l.n3', 'l.n7'], side: -1 },
  { unit: 'midR', keys: ['l.n4', 'l.n8'], side: 1 },
] as const
export function nightSlotVis(s: number, t: number, slot: number, k: number) {
  const chapter = window4(s - CH.night, 0.42, 0.55, 0.92, 1.02)
  const period = 9
  const tt = (t + slot * 2.1) % (period * 2)
  const phase = Math.floor(tt / period)
  const lt = (tt % period) / period
  if (phase !== k) return 0
  return chapter * smoothstep(0.02, 0.1, lt) * (1 - smoothstep(0.86, 0.96, lt))
}
