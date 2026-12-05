import { Vector3 } from 'three'
import { CH, type ChapterId } from '../core/chapters'
import type { BrandKey } from '../ui/lazy'
import type { CardKind } from '../ui/Cards'
import { smoothstep, window4 } from '../core/math'
import { B, CHANNEL_ORIGINS, CHANNEL_OUT, CROWN, HERO_SRC, NAMED, PROPERTIES, UNIT12, floorY, frontWindowCenter } from './layout'
import { HERO_EVENTS, heroEventVis, heroSourceVis, NIGHT_SLOTS, nightSlotVis } from './story'

export type Variant = 'event' | 'tag' | 'insight' | 'kpi' | 'node' | 'card' | 'noise' | 'fixed'
export interface LabelDef {
  id: string
  pos: Vector3
  /** i18n key, or raw text when `raw` */
  key: string
  raw?: boolean
  vis: (s: number, t: number) => number
  /** pill offset from the anchor in px (desktop) */
  dx: number
  dy: number
  /** offset on mobile (defaults to a vertical stack above the anchor) */
  mdx?: number
  mdy?: number
  variant: Variant
  mobile?: boolean
  /** show a leader line + anchor dot */
  line?: boolean
  /** brand logo shown in the pill (lazy) */
  logo?: BrandKey
  /** structured card (variant 'card') */
  card?: CardKind
  /** chapter whose proximity loads the logo/card images */
  ch?: ChapterId
}

const L: LabelDef[] = []
const seq = (l: number, a: number, b: number, last = false) => window4(l, a - 0.02, a + 0.03, last ? 0.98 : b - 0.03, last ? 1.04 : b + 0.01)

// ---------------- hero: chain of events at Unit 12
const unitFront = NAMED.unit12.pos.clone().setZ(B.balconyZ + 0.15)
HERO_EVENTS.forEach((key, i) => {
  L.push({ id: 'hero' + i, pos: unitFront, key, vis: (s, t) => heroEventVis(s, t, i), dx: 64, dy: -30, mdx: 0, mdy: -64, variant: 'event', mobile: true, line: true, logo: i === 0 ? 'airbnb' : undefined, ch: 'hero' })
})

// the booking channel at the origin of the hero signal
L.push({ id: 'heroSrc', pos: HERO_SRC, key: 'Airbnb', raw: true, vis: (s, t) => heroSourceVis(s, t), dx: 0, dy: -16, mdx: 0, mdy: -16, variant: 'tag', mobile: true, logo: 'airbnb', ch: 'hero' })

// ---------------- the problem today: the noise of scattered tools around the building, resolving into order
// (official pains/noise from rushd.tech; each noise is answered in place by what Rushd does instead)
const front6 = B.balconyZ + 0.1
const NOISE: [string, string, Vector3, number, number, boolean][] = [
  // key, resolved key, anchor, dx, dy, on mobile
  ['l.x1', 'l.y1', frontWindowCenter(13, 0, 0).setZ(front6), -60, -14, true],
  ['l.x2', 'l.y2', frontWindowCenter(11, 1, 2).setZ(front6), 40, -40, false],
  ['l.x3', 'l.y3', frontWindowCenter(9, 0, 0).setZ(front6), -70, 6, true],
  ['l.x4', 'l.y4', frontWindowCenter(7, 1, 1).setZ(front6), 30, -34, false],
  ['l.x5', 'l.y5', frontWindowCenter(5, 0, 1).setZ(front6), -80, 4, false],
  ['l.x6', 'l.y6', new Vector3(-4, 3.2, 12.5), -60, 30, true],
]
NOISE.forEach(([kx, ky, pos, dx, dy, mob], i) => {
  const a = 0.08 + i * 0.045
  L.push({ id: 'px' + i, pos, key: kx, vis: (s) => window4(s - CH.problem, a, a + 0.06, 0.52 + i * 0.008, 0.58 + i * 0.008), dx, dy, mdx: 0, mdy: -36 - (i % 2) * 34, variant: 'noise', mobile: mob, line: true })
  L.push({ id: 'py' + i, pos, key: ky, vis: (s) => window4(s - CH.problem, 0.6 + i * 0.03, 0.66 + i * 0.03, 0.95, 1.03), dx, dy, mdx: 0, mdy: -36 - (i % 2) * 34, variant: 'fixed', mobile: mob, line: true })
})

// ---------------- channels
CHANNEL_ORIGINS.forEach((c, i) => {
  L.push({
    id: 'ch' + i,
    pos: c.entry.clone().add(new Vector3(0, 1.0 + (i % 2) * 1.3, 4.5)),
    key: c.key,
    raw: !c.key.startsWith('l.'),
    vis: (s) => window4(s - CH.channels, 0.2 + i * 0.03, 0.3 + i * 0.03, 0.6, 0.68),
    dx: 0,
    dy: -18,
    variant: 'tag',
    mobile: i % 2 === 0,
    logo: c.logo,
    ch: 'channels',
  })
})
// a real booking arriving at the core
L.push({ id: 'cardBooking', pos: new Vector3(1.95, 4.4, 1.2), key: '', vis: (s) => window4(s - CH.channels, 0.36, 0.44, 0.62, 0.7), dx: -60, dy: 60, mdx: 0, mdy: -150, variant: 'card', card: 'booking', mobile: true, ch: 'channels' })
L.push({ id: 'core', pos: new Vector3(1.95, 5.8, 1.2), key: 'l.core', vis: (s) => window4(s - CH.channels, 0.3, 0.4, 0.95, 1.02), dx: -70, dy: -20, variant: 'node', mobile: true })
CHANNEL_OUT.forEach((c, i) => {
  L.push({ id: 'out' + i, pos: c.exit.clone().add(new Vector3(0, 0.2, 4)), key: c.key, vis: (s) => window4(s - CH.channels, 0.72 + i * 0.03, 0.8 + i * 0.03, 0.97, 1.03), dx: 0, dy: 22, variant: 'tag', mobile: true })
})

// ---------------- access (at the smart lock)
const lockPos = new Vector3(UNIT12.doorX + 0.34, UNIT12.y0 + 1.13, UNIT12.z0 - 0.16)
;[
  ['l.acc1', 0.26, 0.45],
  ['l.acc2', 0.46, 0.64],
  ['l.acc3', 0.65, 0.76],
  ['l.acc4', 0.77, 0.97],
].forEach(([key, a, b], i) => {
  L.push({ id: 'acc' + i, pos: lockPos, key: key as string, vis: (s) => seq(s - CH.access, a as number, b as number), dx: -70, dy: -120, mdx: 0, mdy: -120, variant: 'event', mobile: true, line: true })
})

L.push({ id: 'cardCode', pos: lockPos, key: '', vis: (s) => seq(s - CH.access, 0.5, 0.76), dx: -60, dy: 40, mdx: 0, mdy: -150, variant: 'card', card: 'code', mobile: true, ch: 'access' })

// ---------------- unit journey
const Y = UNIT12.y0
;[
  ['l.u1', new Vector3(UNIT12.x1 - 0.06, Y + 2.0, 6.6), 0.02, 0.24],
  ['l.u2', new Vector3(UNIT12.x0 + 1.4, Y + 0.9, 6.6), 0.24, 0.39],
  ['l.u3', lockPos.clone().setZ(UNIT12.z0 + 0.05), 0.4, 0.52],
  ['l.u4', new Vector3(UNIT12.doorX, Y + 1.2, 5.25), 0.53, 0.65],
  ['l.u5', new Vector3(UNIT12.x0 + 1.4, Y + 0.9, 6.6), 0.66, 0.8],
  ['l.u6', new Vector3(-5.6, Y + 1.6, 8.6), 0.82, 0.98],
].forEach(([key, pos, a, b], i) => {
  L.push({ id: 'u' + i, pos: pos as Vector3, key: key as string, vis: (s) => seq(s - CH.unit, a as number, b as number), dx: i % 2 ? 60 : -60, dy: -70, mdx: 0, mdy: -80, variant: 'event', mobile: true, line: true })
})

L.push({ id: 'cardTaskU', pos: new Vector3(UNIT12.x0 + 1.4, Y + 0.9, 6.6), key: '', vis: (s) => seq(s - CH.unit, 0.68, 0.8), dx: 70, dy: -40, mdx: 0, mdy: -200, variant: 'card', card: 'task', mobile: false, ch: 'unit' })

// ---------------- night tower
NIGHT_SLOTS.forEach((slot, si) => {
  const u = NAMED[slot.unit as keyof typeof NAMED]
  slot.keys.forEach((key, ki) => {
    L.push({
      id: `n${si}${ki}`,
      pos: u.pos.clone().setZ(B.balconyZ + 0.1),
      key,
      vis: (s, t) => nightSlotVis(s, t, si, ki),
      dx: slot.side * 70,
      dy: -26,
      mdx: slot.side * 20,
      mdy: -46,
      variant: 'event',
      mobile: si < 2,
      line: true,
      logo: key === 'l.n5' ? 'booking' : undefined,
      ch: 'night',
    })
  })
})

// ---------------- core reveal: everything connects through one layer
const front = B.balconyZ + 0.06
const corePts: [string, Vector3, number][] = [
  ['l.c.units', new Vector3(-14.3, floorY(11), front), -1],
  ['l.c.bookings', new Vector3(-0.62, floorY(14) + 1.5, B.slotZ + 0.2), 1],
  ['l.c.guests', new Vector3(14.3, floorY(9), front), 1],
  ['l.c.payments', new Vector3(-14.3, floorY(5), front), -1],
  ['l.c.locks', new Vector3(14.3, floorY(13), front), 1],
  ['l.c.cleaning', new Vector3(14.3, floorY(4), front), 1],
  ['l.c.maintenance', new Vector3(-15.33, floorY(8), 0), -1],
  ['l.c.vendors', new Vector3(14.3, floorY(1) + 2, front), 1],
  ['l.c.analytics', CROWN, 1],
]
corePts.forEach(([key, pos, side], i) => {
  L.push({ id: 'c' + i, pos, key, vis: (s) => window4(s - CH.core, 0.2 + i * 0.035, 0.3 + i * 0.035, 0.92, 1.0), dx: side * 26, dy: 0, mdx: side * 10, mdy: 0, variant: 'node', mobile: false, line: false })
})

// ---------------- money (office desk)
;[
  ['l.m1', new Vector3(8.75, 4.27, -6.8), 0.28, 0.5],
  ['l.m3', new Vector3(7.9, 4.55, -7.06), 0.64, 0.98],
].forEach(([key, pos, a, b], i) => {
  L.push({ id: 'm' + i, pos: pos as Vector3, key: key as string, vis: (s) => seq(s - CH.money, a as number, b as number, i === 1), dx: [70, 0][i], dy: [-40, -90][i], mdx: 0, mdy: -60, variant: 'event', mobile: true, line: true })
})
L.push({ id: 'cardInvoice', pos: new Vector3(7.15, 4.27, -6.78), key: '', vis: (s) => seq(s - CH.money, 0.45, 0.98, true), dx: 0, dy: -46, mdx: 0, mdy: -170, variant: 'card', card: 'invoice', mobile: true, ch: 'money', line: true })

// ---------------- services (back of house)
const cartPos = new Vector3(7.8, -2.9, -2.4)
const acPos = new Vector3(14.0, -1.3, -7.2)
;['l.s1', 'l.s2', 'l.s3', 'l.s4', 'l.s5', 'l.s6', 'l.s7'].forEach((key, i) => {
  const a = 0.3 + i * 0.095
  L.push({ id: 's' + i, pos: i < 5 ? cartPos : acPos, key, vis: (s) => seq(s - CH.services, a, a + 0.095, i === 6), dx: i < 5 ? -40 : -60, dy: -90, mdx: 0, mdy: -80, variant: 'event', mobile: true, line: true })
})

if (false) L.push({ id: 'cardTaskS', pos: cartPos, key: '', vis: (s) => seq(s - CH.services, 0.585, 0.775), dx: -70, dy: 80, mdx: 0, mdy: -190, variant: 'card', card: 'task', mobile: true, ch: 'services' })

// ---------------- network
Object.values(PROPERTIES).forEach((p, i) => {
  L.push({ id: 'net' + i, pos: p.node, key: p.key, vis: (s) => window4(s - CH.network, 0.32 + i * 0.04, 0.42 + i * 0.04, 0.95, 1.05), dx: 0, dy: -26, variant: 'node', mobile: false })
})
L.push({ id: 'netR', pos: CROWN, key: 'l.net.rushd', vis: (s) => window4(s - CH.network, 0.3, 0.4, 0.95, 1.05), dx: 0, dy: -26, variant: 'node', mobile: true })

// ---------------- analytics (rooftop): KPIs on the property, AI insights as recommendations
const ROOF = B.lobbyH + B.floors * B.floorH + 0.5
;[
  // anchored to what the rooftop camera sees: the roof deck, the facade below and the forecourt
  ['l.a.occ', new Vector3(8.9, ROOF + 3.9, -1.5), 'kpi'],
  ['l.a.adr', new Vector3(-6, ROOF + 4, 8), 'kpi'],
  ['l.a.rev', new Vector3(8.9, ROOF + 9, -1.5), 'kpi'],
  ['l.a.i1', new Vector3(15.5, 47, B.balconyZ + 0.1), 'insight'],
  ['l.a.i2', new Vector3(30, 2, 60), 'insight'],
  ['l.a.i3', new Vector3(15.5, 26, B.balconyZ + 0.1), 'insight'],
].forEach(([key, pos, variant], i) => {
  L.push({
    id: 'a' + i,
    pos: pos as Vector3,
    key: key as string,
    vis: (s) => window4(s - CH.analytics, 0.45 + i * 0.05, 0.55 + i * 0.05, 0.95, 1.05),
    dx: 0,
    dy: -22,
    variant: variant as Variant,
    mobile: i % 2 === 0,
  })
})

export const LABELS = L
export const labelOpacityCurve = (v: number) => smoothstep(0, 1, v)
