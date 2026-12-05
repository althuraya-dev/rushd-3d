import { Vector3 } from 'three'

/**
 * World layout (metres). The tower's front faces +Z.
 * Footprint x ∈ [-15, 15], z ∈ [-10, 10]. Ground at y = 0.
 */
export const B = {
  halfW: 15,
  halfD: 10,
  lobbyH: 7,
  floorH: 3.5,
  slab: 0.5,
  floors: 14,
  slotHalf: 2.5,
  slotZ: 7.5,
  winZ: 9.0,
  pierZ: 11.7,
  balconyZ: 11.6,
  shaftHalf: 2,
}
export const ROOF_Y = B.lobbyH + B.floors * B.floorH // 56
/** y of the floor surface of storey k (1-based) */
export const floorY = (k: number) => B.lobbyH + (k - 1) * B.floorH
export const WIN_H = B.floorH - B.slab // 3.0

/** pier centre x positions for one front wing (left wing; mirror for right) */
const pierW = 0.7
const left0 = -B.halfW + pierW / 2
const left3 = -B.slotHalf - pierW / 2
export const FRONT_PIERS_LEFT = [0, 1, 2, 3].map((i) => left0 + ((left3 - left0) * i) / 3)
export const PIER_W = pierW
/** clear bays in left wing: [x0, x1] */
export const FRONT_BAYS_LEFT: [number, number][] = [0, 1, 2].map((i) => [
  FRONT_PIERS_LEFT[i] + pierW / 2,
  FRONT_PIERS_LEFT[i + 1] - pierW / 2,
])
export const FRONT_BAYS_RIGHT: [number, number][] = FRONT_BAYS_LEFT.map(([a, b]) => [-b, -a]).reverse() as [number, number][]

/** side facade bays along z (both sides) */
export const SIDE_PIERS = [-9.65, -4.825, 0, 4.825, 9.65]
export const SIDE_BAYS: [number, number][] = [0, 1, 2, 3].map((i) => [SIDE_PIERS[i] + 0.35, SIDE_PIERS[i + 1] - 0.35])

/** The real, enterable unit (Unit 12): floor 6, two left-wing bays nearest the core slot */
export const UNIT12 = {
  floor: 6,
  y0: floorY(6),
  x0: FRONT_BAYS_LEFT[1][0],
  x1: FRONT_BAYS_LEFT[2][1],
  z0: 4.4,
  z1: B.winZ,
  doorX: -5.2,
}

export const unitCode = (floor: number, face: number, bay: number) => floor * 100 + face * 10 + bay

/** Window centre for a front bay (face 0 = left wing, 1 = right wing) */
export function frontWindowCenter(floor: number, wing: 0 | 1, bay: number) {
  const [a, b] = (wing === 0 ? FRONT_BAYS_LEFT : FRONT_BAYS_RIGHT)[bay]
  return new Vector3((a + b) / 2, floorY(floor) + WIN_H / 2, B.winZ + 0.05)
}

/** Named units used in the story (code used by the window shader highlight) */
export const NAMED = {
  unit12: { pos: new Vector3((FRONT_BAYS_LEFT[2][0] + FRONT_BAYS_LEFT[2][1]) / 2, floorY(6) + 1.5, B.winZ + 0.1), code: -12 },
  loft3: { pos: frontWindowCenter(11, 1, 0), code: unitCode(11, 1, 0) },
  studio5: { pos: frontWindowCenter(4, 0, 0), code: unitCode(4, 0, 0) },
  unit9: { pos: frontWindowCenter(9, 1, 2), code: unitCode(9, 1, 2) },
  upperL: { pos: frontWindowCenter(12, 0, 1), code: unitCode(12, 0, 1) },
  midR: { pos: frontWindowCenter(7, 1, 1), code: unitCode(7, 1, 1) },
  lowR: { pos: frontWindowCenter(3, 1, 2), code: unitCode(3, 1, 2) },
  topR: { pos: frontWindowCenter(13, 1, 2), code: unitCode(13, 1, 2) },
}

/** Interior rooms */
export const OFFICE = { x0: 2, x1: 14.2, z0: -9.6, z1: -3.6, y: 3.5 }
export const SERVICE = { x0: 2.3, x1: 14.2, z0: -9.6, z1: 1.8, y0: -4.2, y1: -0.4 }
export const CORRIDOR = { x0: -10.6, x1: 2, z0: 2, z1: 4.2 }

/** Neighbouring properties and partners connected in "the network" chapter */
export const PROPERTIES = {
  villas: { pos: new Vector3(66, 0, -132), node: new Vector3(66, 13, -132), key: 'l.net.owners' },
  operator: { pos: new Vector3(-272, 0, -68), node: new Vector3(-272, 37, -68), key: 'l.net.operators' },
  vendors: { pos: new Vector3(-168, 0, 60), node: new Vector3(-168, 12, 60), key: 'l.net.vendors' },
  gov: { pos: new Vector3(144, 0, -68), node: new Vector3(144, 26, -68), key: 'l.net.gov' },
  channels: { pos: new Vector3(40, 0, -160), node: new Vector3(30, 120, -120), key: 'l.net.channels' },
}
export const CROWN = new Vector3(0, ROOF_Y + 4.6, 0)

/** Booking channels streaming into the lobby core, and rates/availability streaming out */
export const CHANNEL_ORIGINS: { key: string; logo?: 'airbnb' | 'booking' | 'expedia' | 'gathern' | 'agoda' | 'vrbo'; entry: Vector3; far: Vector3 }[] = [
  { key: 'Airbnb', logo: 'airbnb', entry: new Vector3(-8.2, 4.6, 9.2), far: new Vector3(-70, 26, 120) },
  { key: 'Booking.com', logo: 'booking', entry: new Vector3(-4.9, 5.6, 9.2), far: new Vector3(-30, 40, 150) },
  { key: 'Expedia', logo: 'expedia', entry: new Vector3(-1.6, 4.9, 9.2), far: new Vector3(10, 48, 160) },
  { key: 'Gathern', logo: 'gathern', entry: new Vector3(1.9, 5.8, 9.2), far: new Vector3(40, 36, 150) },
  { key: 'Agoda', logo: 'agoda', entry: new Vector3(4.6, 4.5, 9.2), far: new Vector3(70, 30, 135) },
  { key: 'Vrbo', logo: 'vrbo', entry: new Vector3(7.2, 5.6, 9.2), far: new Vector3(95, 26, 120) },
  { key: 'l.direct', entry: new Vector3(9.6, 4.8, 9.2), far: new Vector3(115, 18, 95) },
]
export const CHANNEL_OUT = [
  { key: 'l.rates', exit: new Vector3(-5.5, 2.4, 9.2), far: new Vector3(-60, 10, 110) },
  { key: 'l.availability', exit: new Vector3(2.6, 2.2, 9.2), far: new Vector3(20, 14, 140) },
  { key: 'l.calendar', exit: new Vector3(8.5, 2.6, 9.2), far: new Vector3(90, 12, 110) },
]


/** The hero reflecting pool in the foreground of the opening shot (still water, stone deck) */
export const HERO_POOL = { x0: -34, x1: 4, z0: 68, z1: 104 }
/** forecourt reflecting pool at the foot of the tower */
export const PLAZA_POOL = { x0: -12.4, x1: 12.4, z0: 21.6, z1: 36.4 }

/** where the hero signal enters the frame: the booking channel it comes from */
export const HERO_SRC = new Vector3(18.5, 57, 9)
