import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  PointsMaterial,
  SphereGeometry,
  Vector3,
  type Material,
  type WebGLProgramParametersWithUniforms,
} from 'three'
import { hash } from '../core/math'
import { state } from '../core/store'
import { CH } from '../core/chapters'
import { glowTexture } from './canvasTex'
import { palmCrown } from './plants'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { U, sky } from './timeOfDay'

/**
 * A Riyadh residential district around the property, generated on the real street grammar of the
 * city's northern neighbourhoods: an orthogonal grid of local streets (asphalt, kerbed sidewalks,
 * street lights) every ~100 x 64 m, wide arterials with medians, and blocks filled edge to edge with
 * walled villa compounds (courtyards, pools, shade sails, rooftop parapets, stair rooms, water tanks
 * and AC units), 3-6 storey apartment blocks with balconies and covered parking, mosques with
 * minarets, commercial strips on the arterials and the odd neighbourhood park.
 *
 * Everything is instanced (one draw per kind and tile): unit boxes carry their size, colour and a
 * facade kind; windows are drawn in the shader from world position with box-filtered patterns (no
 * texture to alias or shimmer at distance) and light up at night. Detail falls off with distance:
 * full compounds near the tower, single massings further out, then the haze and the skyline.
 */

// ------------------------------------------------------------------ street grid
/** street centre lines: x = GX0 + j * SX (streets running along z), z = GZ0 + k * SZ (streets along x) */
export const SX = 104
export const SZ = 64
export const GX0 = -116
export const GZ0 = 156
const HW = 7 // local street half width (9 m carriageway + 2.5 m sidewalks)
const AHW = 22 // arterial half width
/** arterials (grid indices) */
const ART_J = new Set([4, -4]) // x = 300, -532
const ART_K = new Set([-8, 5]) // z = -356, 476
export const ARTERIALS: [number, number, number, number, number][] = [
  [GX0 + 4 * SX, 900, GX0 + 4 * SX, -2600, AHW],
  [GX0 - 4 * SX, 900, GX0 - 4 * SX, -2600, AHW],
  [-2600, GZ0 - 8 * SZ, 2600, GZ0 - 8 * SZ, AHW],
  [-2600, GZ0 + 5 * SZ, 2600, GZ0 + 5 * SZ, AHW],
]
const hwX = (j: number) => (ART_J.has(j) ? AHW : HW)
const hwZ = (k: number) => (ART_K.has(k) ? AHW : HW)

/** the property's own superblock (no streets cross it) */
export const SITE = { x0: GX0 + HW, x1: GX0 + 2 * SX - HW, z0: GZ0 - 4 * SZ + HW, z1: GZ0 - HW }
/** special plots used by the network chapter */
export const SPECIAL = {
  operator: { x: GX0 - 1.5 * SX, z: GZ0 - 3.5 * SZ },
  vendors: { x: GX0 - SX / 2, z: GZ0 - 1.5 * SZ },
  gov: { x: GX0 + 2.5 * SX, z: GZ0 - 3.5 * SZ },
}

// ------------------------------------------------------------------ palette
const C = (h: string) => new Color(h)
const WALLS = ['#dccbab', '#d5c19f', '#cbb592', '#e3d6bf', '#c8b28d', '#d9c8aa', '#c2aa85', '#d2bd9b', '#e6dcca', '#cdb99a'].map(C)
const ASPHALT = C('#5d5954')
const ASPHALT_ART = C('#55514d')
const SIDEWALK = C('#cfc4b2')
const KERB = C('#e2dbcf')
const PLOT = ['#d8ccb7', '#d2c4ab', '#ddd3c2', '#cbbfa8'].map(C)
const GATE = C('#4b4540')
const METAL = C('#8d8a85')
const AC = C('#c2beb6')
const SAIL = C('#efe9de')
const GLASSCAR = C('#23272b')
const CARS = ['#f3f3f1', '#f3f3f1', '#eeeeec', '#c9cbcd', '#b4b6b8', '#2b2d30', '#8e8b85', '#d8cdb8', '#6d1f22', '#f3f3f1', '#1f2a3a'].map(C)
const SIGNS = ['#2f4f43', '#6c2b22', '#1e3550', '#b85a1c', '#3a3633', '#7a6a4f'].map(C)
const GREEN = ['#6d7a45', '#5f6d3d', '#77834e', '#566339', '#808a55'].map(C)
const PARK = C('#8f9864')
const PAVE_LIGHT = C('#e3d9c8')

const wall = (i: number) => WALLS[Math.floor(hash(i * 1.37 + 0.2) * WALLS.length)].clone().multiplyScalar(0.9 + hash(i * 3.1) * 0.12)

// facade kinds (shader)
const K_PLAIN = 0
const K_VILLA = 1
const K_APT = 2
const K_SHOP = 3
const K_OFFICE = 4

type Box = { x: number; y: number; z: number; w: number; h: number; d: number; c: Color; k: number; ry?: number; rx?: number }
type Item = { x: number; y: number; z: number; sx: number; sy: number; sz: number; c: Color; ry?: number }

class Tile {
  boxes: Box[] = []
  pools: Item[] = []
  tanks: Item[] = []
  domes: Item[] = []
  cones: Item[] = []
  crowns: Item[] = []
  lamps: Item[] = []
  palms: Item[] = []
  center = false
}

const TILE = 1400
const tileOf = (x: number, z: number) => `${Math.floor((x + TILE / 2) / TILE)},${Math.floor((z + TILE / 2) / TILE)}`

export interface DistrictData {
  tiles: Tile[]
  lights: { pos: Float32Array; col: Float32Array }
}

function inRect(x: number, z: number, r: { x0: number; x1: number; z0: number; z1: number }, m = 0) {
  return x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m
}

/** builds the whole district (pure data; deterministic) */
export function buildDistrict(mobile: boolean, avoid: { x: number; z: number; r: number }[]): DistrictData {
  // lite (software-rendered) mode: a small detailed ring around the property, simple massing beyond
  const R1 = state.soft ? 240 : mobile ? 420 : 720 // full compounds
  const R2 = state.soft ? 1300 : mobile ? 1900 : 2500 // massing only
  const tiles = new Map<string, Tile>()
  const T = (x: number, z: number) => {
    const key = tileOf(x, z)
    let t = tiles.get(key)
    if (!t) {
      tiles.set(key, (t = new Tile()))
      t.center = key === '0,0'
    }
    return t
  }
  const lightPos: number[] = []
  const lightCol: number[] = []
  const warm = C('#ffb768')
  const white = C('#fff0d6')
  const lamp = (x: number, z: number, h: number, i: number) => {
    lightPos.push(x, h, z)
    const c = hash(i * 4.4) < 0.7 ? warm : white
    const k = 0.75 + hash(i * 5.5) * 0.4
    lightCol.push(c.r * k, c.g * k, c.b * k)
  }

  let uid = 0
  const box = (t: Tile, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: Color, k = K_PLAIN) => {
    t.boxes.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, w: Math.abs(x1 - x0), h: Math.abs(y1 - y0), d: Math.abs(z1 - z0), c, k })
  }

  const jMin = Math.floor((-R2 - GX0) / SX) - 1
  const jMax = Math.ceil((R2 - GX0) / SX) + 1
  const kMin = Math.floor((-R2 - GZ0) / SZ) - 1
  const kMax = Math.ceil((R2 - GZ0) / SZ) + 1

  // ---------------------------------------------------------------- streets
  for (let j = jMin; j <= jMax; j++) {
    const x = GX0 + j * SX
    const hw = hwX(j)
    const art = ART_J.has(j)
    const zA = GZ0 + kMin * SZ
    const zB = GZ0 + kMax * SZ
    // split each street into pieces per tile (culling) and skip the property's superblock
    for (let k = kMin; k < kMax; k++) {
      const z0 = GZ0 + k * SZ
      const z1 = z0 + SZ
      const cz = (z0 + z1) / 2
      const r = Math.hypot(x, cz)
      if (r > R2) continue
      if (x > SITE.x0 && x < SITE.x1 && cz > SITE.z0 && cz < SITE.z1) continue
      const t = T(x, cz)
      box(t, x - hw + (art ? 4 : 2.5), -0.04, z0, x + hw - (art ? 4 : 2.5), 0.02, z1, art ? ASPHALT_ART : ASPHALT)
      if (r < R1 + 200) {
        // sidewalks + kerbs (between the cross streets)
        const za = z0 + hwZ(k)
        const zb = z1 - hwZ(k + 1)
        const sw = art ? 4 : 2.5
        for (const s of [-1, 1]) {
          const xe = x + s * hw
          box(t, Math.min(xe, xe - s * sw), 0, za, Math.max(xe, xe - s * sw), 0.16, zb, SIDEWALK)
          box(t, Math.min(xe - s * sw, xe - s * (sw + 0.18)), 0, za, Math.max(xe - s * sw, xe - s * (sw + 0.18)), 0.17, zb, KERB)
        }
        if (art) box(t, x - 2, 0, za, x + 2, 0.22, zb, KERB)
        // street lights: one side on local streets, both sides + median on arterials
        if (r < R1) {
          for (let zz = za + 6; zz < zb - 4; zz += art ? 32 : 30) {
            const sides = art ? [0] : [hash(j * 3.3) > 0.5 ? 1 : -1]
            for (const s of sides) {
              const lx = x + s * (hw - 0.6)
              box(t, lx - 0.09, 0, zz - 0.09, lx + 0.09, 8.5, zz + 0.09, METAL)
              const ax = art ? 1.6 : -s * 1.6
              box(t, Math.min(lx, lx + ax), 8.35, zz - 0.06, Math.max(lx, lx + ax), 8.5, zz + 0.06, METAL)
              if (art) box(t, lx - 1.6, 8.35, zz - 0.06, lx, 8.5, zz + 0.06, METAL)
              const heads = art ? [lx + 1.5, lx - 1.5] : [lx + ax * 0.94]
              for (const hx of heads) {
                t.lamps.push({ x: hx, y: 8.28, z: zz, sx: 0.55, sy: 0.12, sz: 0.28, c: white })
                lamp(hx, zz, 8.1, uid++)
              }
            }
          }
          // a dashed centre line on local streets near the tower
          if (!art && r < 300) for (let zz = za + 2; zz < zb - 3; zz += 9) box(t, x - 0.07, 0.02, zz, x + 0.07, 0.03, zz + 3.2, KERB)
          if (art) for (const s of [-1, 1]) box(t, x + s * 9.6 - 0.08, 0.02, za, x + s * 9.6 + 0.08, 0.03, zb, KERB)
        }
      } else if (r < R2 - 100) {
        // far: light points along the street every 45 m
        for (let zz = z0 + 10; zz < z1; zz += 45) lamp(x + (hash(zz) > 0.5 ? hw : -hw) * 0.8, zz, 7, uid++)
      }
    }
    void zA
    void zB
  }
  for (let k = kMin; k <= kMax; k++) {
    const z = GZ0 + k * SZ
    const hw = hwZ(k)
    const art = ART_K.has(k)
    for (let j = jMin; j < jMax; j++) {
      const x0 = GX0 + j * SX
      const x1 = x0 + SX
      const cx = (x0 + x1) / 2
      const r = Math.hypot(cx, z)
      if (r > R2) continue
      if (z > SITE.z0 && z < SITE.z1 && cx > SITE.x0 && cx < SITE.x1) continue
      const t = T(cx, z)
      // (crossings: the asphalt pieces overlap at the same height and colour, so they read as one)
      box(t, x0, -0.04, z - hw + (art ? 4 : 2.5), x1, 0.02, z + hw - (art ? 4 : 2.5), art ? ASPHALT_ART : ASPHALT)
      if (r < R1 + 200) {
        const xa = x0 + hwX(j)
        const xb = x1 - hwX(j + 1)
        const sw = art ? 4 : 2.5
        for (const s of [-1, 1]) {
          const ze = z + s * hw
          box(t, xa, 0, Math.min(ze, ze - s * sw), xb, 0.16, Math.max(ze, ze - s * sw), SIDEWALK)
          box(t, xa, 0, Math.min(ze - s * sw, ze - s * (sw + 0.18)), xb, 0.17, Math.max(ze - s * sw, ze - s * (sw + 0.18)), KERB)
        }
        if (art) box(t, xa, 0, z - 2, xb, 0.22, z + 2, KERB)
        if (r < R1) {
          for (let xx = xa + 6; xx < xb - 4; xx += art ? 32 : 30) {
            const s = hash(k * 7.7) > 0.5 ? 1 : -1
            const lz = z + (art ? 0 : s * (hw - 0.6))
            box(t, xx - 0.09, 0, lz - 0.09, xx + 0.09, 8.5, lz + 0.09, METAL)
            const az = art ? 1.6 : -s * 1.6
            box(t, xx - 0.06, 8.35, Math.min(lz, lz + az), xx + 0.06, 8.5, Math.max(lz, lz + az), METAL)
            if (art) box(t, xx - 0.06, 8.35, lz - 1.6, xx + 0.06, 8.5, lz, METAL)
            const heads = art ? [lz + 1.5, lz - 1.5] : [lz + az * 0.94]
            for (const hz of heads) {
              t.lamps.push({ x: xx, y: 8.28, z: hz, sx: 0.28, sy: 0.12, sz: 0.55, c: white })
              lamp(xx, hz, 8.1, uid++)
            }
          }
          if (!art && r < 300) for (let xx = xa + 2; xx < xb - 3; xx += 9) box(t, xx, 0.02, z - 0.07, xx + 3.2, 0.03, z + 0.07, KERB)
          if (art) for (const s of [-1, 1]) box(t, xa, 0.02, z + s * 9.6 - 0.08, xb, 0.03, z + s * 9.6 + 0.08, KERB)
        }
      } else if (r < R2 - 100) {
        for (let xx = x0 + 10; xx < x1; xx += 45) lamp(xx, z + (hash(xx) > 0.5 ? hw : -hw) * 0.8, 7, uid++)
      }
    }
  }

  // ---------------------------------------------------------------- blocks
  const near = (x: number, z: number) => Math.hypot(x, z) < R1
  for (let j = jMin; j < jMax; j++) {
    for (let k = kMin; k < kMax; k++) {
      const x0 = GX0 + j * SX + hwX(j)
      const x1 = GX0 + (j + 1) * SX - hwX(j + 1)
      const z0 = GZ0 + k * SZ + hwZ(k)
      const z1 = GZ0 + (k + 1) * SZ - hwZ(k + 1)
      const cx = (x0 + x1) / 2
      const cz = (z0 + z1) / 2
      const r = Math.hypot(cx, cz)
      if (r > R2) continue
      if (inRect(cx, cz, SITE)) continue
      if (avoid.some((a) => Math.hypot(a.x - cx, a.z - cz) < a.r)) continue
      const t = T(cx, cz)
      const seed = j * 131.7 + k * 17.3
      const h = hash(seed)
      const cell = { x0, x1, z0, z1 }

      // ---- special plots of the network chapter
      if (Math.abs(cx - SPECIAL.operator.x) < 1 && Math.abs(cz - SPECIAL.operator.z) < 1) {
        operatorPlot(t, cell, box)
        continue
      }
      if (Math.abs(cx - SPECIAL.vendors.x) < 1 && Math.abs(cz - SPECIAL.vendors.z) < 1) {
        vendorPlot(t, cell, box)
        continue
      }
      if (Math.abs(cx - SPECIAL.gov.x) < 1 && Math.abs(cz - SPECIAL.gov.z) < 1) {
        govPlot(t, cell, box)
        continue
      }

      // the blocks east of the property, seen beside the tower in the opening shot: a palm park
      // ... and the row behind the property, which closes the opening shot's left edge
      if ((j === 1 && k >= -3 && k <= -1) || ((j === 0 || j === -1) && k === -5)) {
        palmPark(t, cell, seed, box)
        continue
      }
      if (!near(cx, cz)) {
        // ---- massing only: plot ground + one body (and sometimes a stair room) per lot
        box(t, x0, 0, z0, x1, 0.1, z1, PLOT[Math.floor(hash(seed * 1.9) * PLOT.length)])
        const downtown = Math.hypot(cx - 1150, cz + 1950) < 700
        if (downtown || h < 0.2) {
          const f = downtown ? 4 + Math.floor(hash(seed * 2.3) * 5) : 3 + Math.floor(hash(seed * 2.3) * 3)
          for (const s of [0, 1]) {
            const bx0 = x0 + 4 + s * ((x1 - x0) / 2)
            box(t, bx0, 0, z0 + 5, bx0 + (x1 - x0) / 2 - 8, f * 3.4, z1 - 5, wall(seed + s), K_APT)
          }
        } else {
          // (past the near ring a row of villas reads as one terrace of massings: two boxes per half block)
          for (let a = 0; a < 2; a++)
            for (let b = 0; b < 2; b++) {
              const pw = (x1 - x0) / 2
              const pd = (z1 - z0) / 2
              const px = x0 + a * pw
              const pz = z0 + b * pd
              const i = seed * 3 + a * 7 + b * 13
              const hh = hash(i * 1.7) < 0.2 ? 10.2 : 7
              box(t, px + 2.5, 0, pz + (b ? 3 : 5), px + pw - 2.5, hh, pz + pd - (b ? 5 : 3), wall(i), K_VILLA)
              if (hash(i * 2.9) < 0.7) box(t, px + 6 + hash(i) * 20, hh, pz + 8, px + 12 + hash(i) * 20, hh + 3, pz + 12, wall(i + 1), K_PLAIN)
            }
        }
        continue
      }

      // ---- full detail near the tower
      const artSide = ART_K.has(k) ? 'n' : ART_K.has(k + 1) ? 's' : ART_J.has(j) ? 'w' : ART_J.has(j + 1) ? 'e' : null
      if (artSide && (artSide === 'n' || artSide === 's')) {
        // commercial strip facing the arterial, villas / apartments behind
        const mid = (z0 + z1) / 2
        if (artSide === 'n') {
          shopStrip(t, { x0, x1, z0, z1: mid }, 'n', seed, box)
          h < 0.5 ? apartments(t, { x0, x1, z0: mid, z1 }, seed, box) : villas(t, { x0, x1, z0: mid, z1 }, seed, box, 1)
        } else {
          shopStrip(t, { x0, x1, z0: mid, z1 }, 's', seed, box)
          h < 0.5 ? apartments(t, { x0, x1, z0, z1: mid }, seed, box) : villas(t, { x0, x1, z0, z1: mid }, seed, box, 1)
        }
        continue
      }
      if (h < 0.06) {
        park(t, cell, seed, box)
        continue
      }
      if (h < 0.15) {
        const mx = (x0 + x1) / 2
        mosque(t, { x0, x1: mx - 1, z0, z1 }, seed, box)
        villasGrid(t, { x0: mx, x1, z0, z1 }, seed, box, 2)
        continue
      }
      const pApt = artSide ? 0.55 : 0.2
      if (h < 0.15 + pApt) {
        apartments(t, cell, seed, box)
        continue
      }
      villasGrid(t, cell, seed, box, 4)
    }
  }
  siteGrounds(T(0, 0), box)
  return { tiles: [...tiles.values()], lights: { pos: new Float32Array(lightPos), col: new Float32Array(lightCol) } }
}

type BoxFn = (t: Tile, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: Color, k?: number) => void
type Rect = { x0: number; x1: number; z0: number; z1: number }

/** a parked car (body, glass cabin, roof); `along` = 'x' or 'z' */
function car(t: Tile, x: number, z: number, along: 'x' | 'z', seed: number) {
  const c = CARS[Math.floor(hash(seed * 2.17) * CARS.length)]
  const L = 4.5 + hash(seed * 3.3) * 0.5
  const W = 1.82
  const suv = hash(seed * 5.1) < 0.45
  const ry = along === 'x' ? 0 : Math.PI / 2
  const hb = suv ? 0.95 : 0.78
  t.boxes.push({ x, y: 0.28 + hb / 2, z, w: L, h: hb, d: W, c, k: K_PLAIN, ry })
  const cab = suv ? 0.62 : 0.5
  t.boxes.push({ x, y: 0.28 + hb + cab / 2, z, w: L * (suv ? 0.62 : 0.5), h: cab, d: W * 0.9, c: GLASSCAR, k: K_PLAIN, ry })
}

function tree(t: Tile, x: number, z: number, s: number, seed: number) {
  t.boxes.push({ x, y: s * 0.75, z, w: 0.22 * s + 0.12, h: s * 1.5, d: 0.22 * s + 0.12, c: C('#5e4c3a'), k: K_PLAIN })
  t.crowns.push({ x, y: s * 1.95, z, sx: s * 1.2, sy: s * 0.95, sz: s * 1.2, c: GREEN[Math.floor(hash(seed * 7.3) * GREEN.length)].clone().multiplyScalar(0.85 + hash(seed) * 0.25), ry: hash(seed * 2) * 6 })
}

/** rooftop clutter: parapet, stair room, tanks, AC units */
function roof(t: Tile, b: { x0: number; x1: number; z0: number; z1: number; y: number }, c: Color, seed: number, box: BoxFn, n = 1) {
  const p = 0.25
  const ph = 1.05
  const pc = c.clone().multiplyScalar(1.03)
  box(t, b.x0, b.y, b.z0, b.x1, b.y + ph, b.z0 + p, pc)
  box(t, b.x0, b.y, b.z1 - p, b.x1, b.y + ph, b.z1, pc)
  box(t, b.x0, b.y, b.z0 + p, b.x0 + p, b.y + ph, b.z1 - p, pc)
  box(t, b.x1 - p, b.y, b.z0 + p, b.x1, b.y + ph, b.z1 - p, pc)
  const w = b.x1 - b.x0
  const d = b.z1 - b.z0
  // stair room / roof annex in one corner
  const sw = Math.min(w * 0.42, 5 + hash(seed) * 2)
  const sd = Math.min(d * 0.45, 4 + hash(seed * 2) * 1.5)
  const cx = hash(seed * 3) < 0.5 ? b.x0 + 1 : b.x1 - 1 - sw
  const cz = hash(seed * 4) < 0.5 ? b.z0 + 1 : b.z1 - 1 - sd
  box(t, cx, b.y, cz, cx + sw, b.y + 2.9, cz + sd, c)
  box(t, cx - 0.1, b.y + 2.9, cz - 0.1, cx + sw + 0.1, b.y + 3.15, cz + sd + 0.1, pc)
  // water tanks on a small stand, beside the stair room
  const nt = n * (1 + Math.floor(hash(seed * 5) * 2))
  for (let i = 0; i < nt; i++) {
    const tx = cx + (cx < b.x0 + w / 2 ? sw + 1.3 + i * 1.7 : -1.3 - i * 1.7)
    const tz = cz + sd * 0.5
    if (tx < b.x0 + 0.8 || tx > b.x1 - 0.8) continue
    t.tanks.push({ x: tx, y: b.y + 2.9 + 0.75, z: tz, sx: 0.7, sy: 1.5, sz: 0.7, c: hash(seed * 9 + i) < 0.6 ? C('#efede8') : C('#c9c3b7') })
  }
  // AC units along the edges
  const na = n * (1 + Math.floor(hash(seed * 6) * 3))
  for (let i = 0; i < na; i++) {
    const e = hash(seed * 11 + i * 3.7)
    const ax = b.x0 + 1.2 + e * (w - 2.4)
    const az = hash(seed * 13 + i) < 0.5 ? b.z0 + 1.1 : b.z1 - 1.1
    box(t, ax - 0.5, b.y, az - 0.35, ax + 0.5, b.y + 0.75, az + 0.35, AC)
  }
}

/** a 2 x n grid of walled villa compounds in a rectangle */
function villasGrid(t: Tile, r: Rect, seed: number, box: BoxFn, cols: number) {
  const mid = (r.z0 + r.z1) / 2
  villas(t, { x0: r.x0, x1: r.x1, z0: r.z0, z1: mid }, seed, box, cols, 'n')
  villas(t, { x0: r.x0, x1: r.x1, z0: mid, z1: r.z1 }, seed + 50, box, cols, 's', true)
}

function villas(t: Tile, r: Rect, seed: number, box: BoxFn, cols = 4, front: 'n' | 's' = 'n', backShared = false) {
  const pw = (r.x1 - r.x0) / cols
  for (let a = 0; a < cols; a++) {
    const i = seed * 7.1 + a * 3.9 + (front === 's' ? 101 : 0)
    const px0 = r.x0 + a * pw
    const px1 = px0 + pw
    const fz = front === 'n' ? r.z0 : r.z1 // street side
    const bz = front === 'n' ? r.z1 : r.z0
    const s = front === 'n' ? 1 : -1 // +z goes into the plot when the front is north
    const c = wall(i)
    const zl = Math.min(fz, bz)
    const zh = Math.max(fz, bz)
    // courtyard ground
    box(t, px0, 0, zl, px1, 0.12, zh, PLOT[Math.floor(hash(i * 1.3) * PLOT.length)])
    // boundary wall (front with a gate, left side, back on one row only, right side on the last lot)
    const wh = 2.8 + hash(i * 2.2) * 0.5
    const wc = c.clone().multiplyScalar(0.97)
    const gx = hash(i * 4.1) < 0.5 ? px0 + 1.2 : px1 - 6.2
    box(t, px0, 0, Math.min(fz, fz + s * 0.25), gx, wh, Math.max(fz, fz + s * 0.25), wc)
    box(t, gx + 5, 0, Math.min(fz, fz + s * 0.25), px1, wh, Math.max(fz, fz + s * 0.25), wc)
    box(t, gx, 0, Math.min(fz, fz + s * 0.12), gx + 5, 2.3, Math.max(fz, fz + s * 0.12), GATE)
    box(t, px0, 0, zl + 0.25, px0 + 0.25, wh, zh - 0.25, wc)
    if (a === cols - 1) box(t, px1 - 0.25, 0, zl + 0.25, px1, wh, zh - 0.25, wc)
    if (!backShared) box(t, px0, 0, Math.min(bz, bz - s * 0.25), px1, wh, Math.max(bz, bz - s * 0.25), wc)
    // the house: set back from the street, sometimes an L with a lower wing
    const depth = Math.abs(bz - fz)
    const sb = 4.5 + hash(i * 5.3) * 2
    const hx0 = px0 + 2.2 + hash(i * 6.1) * 0.8
    const hx1 = px1 - 2.2 - hash(i * 6.7) * 0.8
    const hd = Math.min(depth - sb - 3, 11 + hash(i * 7.3) * 3)
    const hz0 = fz + s * sb
    const hz1 = hz0 + s * hd
    const floors = hash(i * 8.9) < 0.18 ? 3 : 2
    const hh = floors * 3.4 + 0.3
    box(t, hx0, 0, Math.min(hz0, hz1), hx1, hh, Math.max(hz0, hz1), c, K_VILLA)
    // ground-floor entrance canopy / majlis wing
    if (hash(i * 9.7) < 0.55) {
      const wx0 = hash(i * 10.1) < 0.5 ? hx0 : hx1 - (hx1 - hx0) * 0.45
      box(t, wx0, 0, Math.min(hz0, hz0 - s * 2.6), wx0 + (hx1 - hx0) * 0.45, 3.6, Math.max(hz0, hz0 - s * 2.6), c.clone().multiplyScalar(1.02), K_VILLA)
      box(t, wx0 - 0.15, 3.6, Math.min(hz0, hz0 - s * 2.75), wx0 + (hx1 - hx0) * 0.45 + 0.15, 4.25, Math.max(hz0, hz0 - s * 2.75), c.clone().multiplyScalar(1.04))
    }
    roof(t, { x0: hx0, x1: hx1, z0: Math.min(hz0, hz1), z1: Math.max(hz0, hz1), y: hh }, c, i, box)
    // close-up detail for the compounds near the tower (what the low exterior shots see)
    if (Math.hypot((px0 + px1) / 2, fz) < 380) {
      const wcap = c.clone().multiplyScalar(1.08)
      // wall copings: a slightly wider, lighter cap on every boundary wall run
      box(t, px0 - 0.05, wh, Math.min(fz, fz + s * 0.25) - 0.05, gx, wh + 0.14, Math.max(fz, fz + s * 0.25) + 0.05, wcap)
      box(t, gx + 5, wh, Math.min(fz, fz + s * 0.25) - 0.05, px1 + 0.05, wh + 0.14, Math.max(fz, fz + s * 0.25) + 0.05, wcap)
      // gate piers framing the vehicle gate, with a pedestrian door beside it
      for (const gpx of [gx - 0.35, gx + 5]) box(t, gpx, 0, Math.min(fz, fz + s * 0.45) - 0.1, gpx + 0.45, wh + 0.5, Math.max(fz, fz + s * 0.45) + 0.1, wcap)
      const pdx = gx < px0 + 3 ? gx + 6.2 : gx - 2.2
      box(t, pdx, 0, Math.min(fz, fz - s * 0.05), pdx + 1.1, 2.3, Math.max(fz, fz - s * 0.05), GATE)
      // front door of the house (dark timber) under a slim canopy
      const dx = hx0 + (hx1 - hx0) * (hash(i * 21.7) < 0.5 ? 0.3 : 0.62)
      box(t, dx - 0.8, 0.12, Math.min(hz0, hz0 - s * 0.08), dx + 0.8, 2.7, Math.max(hz0, hz0 - s * 0.08), C('#4a3527'))
      box(t, dx - 1.3, 2.85, Math.min(hz0, hz0 - s * 1.2), dx + 1.3, 3.0, Math.max(hz0, hz0 - s * 1.2), wcap)
      // split AC units on the side walls of the upper floor
      for (const sx of [hx0 - 0.3, hx1]) box(t, sx, 4.4, (hz0 + hz1) / 2 - 0.45, sx + 0.3, 5.0, (hz0 + hz1) / 2 + 0.45, AC)
    }
    // driveway shade sail with a car under it
    if (hash(i * 11.3) < 0.55) {
      const sx0 = Math.max(px0 + 0.6, gx - 0.4)
      const sz0 = fz + s * 0.6
      t.boxes.push({ x: sx0 + 2.9, y: 2.75, z: sz0 + s * 2.6, w: 5.6, h: 0.05, d: 5, c: SAIL, k: K_PLAIN, rx: 0.09 * s })
      for (const [qx, qz] of [
        [sx0 + 0.2, sz0 + s * 0.3],
        [sx0 + 5.6, sz0 + s * 0.3],
        [sx0 + 0.2, sz0 + s * 4.9],
        [sx0 + 5.6, sz0 + s * 4.9],
      ])
        box(t, qx - 0.06, 0, qz - 0.06, qx + 0.06, 2.8, qz + 0.06, METAL)
    }
    if (hash(i * 12.7) < 0.65) car(t, gx + 2.5, fz + s * 2.9, 'z', i)
    if (hash(i * 13.9) < 0.25) car(t, gx + 2.5 + (gx < px0 + 3 ? 2.6 : -2.6), fz + s * 2.9, 'z', i + 0.5)
    // garden: pool in the back yard, trees
    const yard = depth - sb - hd
    if (yard > 4.5 && hash(i * 14.3) < 0.42) {
      const pz = hz1 + s * (yard / 2)
      const pwid = Math.min(7, (hx1 - hx0) * 0.55)
      const pxc = (px0 + px1) / 2 + (hash(i * 15.1) - 0.5) * 3
      box(t, pxc - pwid / 2 - 0.5, 0, pz - 2.4, pxc + pwid / 2 + 0.5, 0.15, pz + 2.4, PAVE_LIGHT)
      t.pools.push({ x: pxc, y: 0.12, z: pz, sx: pwid, sy: 0.1, sz: 3.6, c: C('#ffffff') })
    }
    const nt = Math.floor(hash(i * 16.1) * 3.2)
    for (let q = 0; q < nt; q++) {
      const tx = px0 + 1.4 + hash(i * 17 + q) * (pw - 2.8)
      const tz = q % 2 ? fz + s * (1.5 + hash(i * 18 + q) * 2) : bz - s * 1.8
      tree(t, tx, tz, 1.4 + hash(i * 19 + q) * 1.2, i + q)
    }
    // palms along the street in front of some houses
    if (hash(i * 20.3) < 0.35) tree(t, (px0 + px1) / 2, fz - s * 1.4, 1.2, i * 3)
  }
}

function apartments(t: Tile, r: Rect, seed: number, box: BoxFn) {
  box(t, r.x0, 0, r.z0, r.x1, 0.1, r.z1, PAVE_LIGHT)
  const w = r.x1 - r.x0
  const d = r.z1 - r.z0
  const n = w > 60 ? 2 : 1
  const bw = Math.min(38, (w - 8 - (n - 1) * 14) / n)
  for (let b = 0; b < n; b++) {
    const i = seed * 5.3 + b * 9.1
    const c = wall(i)
    const f = 3 + Math.floor(hash(i * 2.1) * 4)
    const bx0 = r.x0 + 4 + b * (bw + 14)
    const bd = Math.min(18, d - 10)
    const bz0 = r.z0 + (d - bd) / 2
    const setback = hash(i * 3.3) < 0.55
    const hMain = (setback ? f - 1 : f) * 3.4 + 0.4
    box(t, bx0, 0, bz0, bx0 + bw, hMain, bz0 + bd, c, K_APT)
    // balconies on both long facades
    for (let fl = 1; fl < (setback ? f - 1 : f); fl++) {
      const y = fl * 3.4
      for (const zz of [bz0 - 1.3, bz0 + bd]) {
        for (let q = 0; q < 3; q++) {
          const qx = bx0 + 2 + q * ((bw - 4) / 3)
          box(t, qx + 0.5, y - 0.05, zz, qx + (bw - 4) / 3 - 0.5, y + 0.12, zz + 1.3, c.clone().multiplyScalar(1.04))
          box(t, qx + 0.5, y + 0.12, zz === bz0 - 1.3 ? zz : zz + 1.18, qx + (bw - 4) / 3 - 0.5, y + 1.15, zz === bz0 - 1.3 ? zz + 0.12 : zz + 1.3, c.clone().multiplyScalar(0.98))
        }
      }
    }
    if (setback) {
      box(t, bx0 + 3, hMain, bz0 + 2.5, bx0 + bw - 3, hMain + 3.4, bz0 + bd - 2.5, c, K_APT)
      // the terrace in front of the setback floor gets a parapet
      roof(t, { x0: bx0 + 3, x1: bx0 + bw - 3, z0: bz0 + 2.5, z1: bz0 + bd - 2.5, y: hMain + 3.4 }, c, i, box, 3)
      const pc = c.clone().multiplyScalar(1.03)
      box(t, bx0, hMain, bz0, bx0 + bw, hMain + 1.0, bz0 + 0.25, pc)
      box(t, bx0, hMain, bz0 + bd - 0.25, bx0 + bw, hMain + 1.0, bz0 + bd, pc)
    } else roof(t, { x0: bx0, x1: bx0 + bw, z0: bz0, z1: bz0 + bd, y: hMain }, c, i, box, 3)
    // covered parking along the long side, with cars
    const pzs = [r.z0 + 0.6, r.z1 - 5.6]
    for (const pz of pzs) {
      if (hash(i * 4.4 + pz) < 0.35) continue
      t.boxes.push({ x: bx0 + bw / 2, y: 2.6, z: pz + 2.5, w: bw - 2, h: 0.08, d: 5.2, c: SAIL, k: K_PLAIN, rx: pz < r.z0 + 1 ? -0.06 : 0.06 })
      for (let q = 0; q < Math.floor((bw - 2) / 2.7); q++) if (hash(i * 6.1 + q + pz) < 0.7) car(t, bx0 + 2.2 + q * 2.7, pz + 2.5, 'z', i + q + pz)
    }
  }
  for (let q = 0; q < 4; q++) tree(t, r.x0 + 2 + hash(seed * 31 + q) * (w - 4), q % 2 ? r.z0 + 7 : r.z1 - 7.5, 1.5 + hash(seed + q) * 0.8, seed + q * 2)
}

function shopStrip(t: Tile, r: Rect, side: 'n' | 's', seed: number, box: BoxFn) {
  box(t, r.x0, 0, r.z0, r.x1, 0.1, r.z1, ASPHALT)
  const c = wall(seed * 2.3)
  const s = side === 'n' ? 1 : -1
  const fz = side === 'n' ? r.z0 : r.z1
  const bz0 = fz + s * 10
  const bz1 = fz + s * (r.z1 - r.z0 - 1.5)
  const zl = Math.min(bz0, bz1)
  const zh = Math.max(bz0, bz1)
  box(t, r.x0 + 2, 0, zl, r.x1 - 2, 8.2, zh, c, K_SHOP)
  roof(t, { x0: r.x0 + 2, x1: r.x1 - 2, z0: zl, z1: zh, y: 8.2 }, c, seed, box, 3)
  // shop signs: one panel per unit across the front
  const n = 6
  const uw = (r.x1 - r.x0 - 4) / n
  for (let q = 0; q < n; q++) {
    const sc = SIGNS[Math.floor(hash(seed * 3 + q * 1.7) * SIGNS.length)]
    box(t, r.x0 + 2 + q * uw + 0.6, 4.1, Math.min(bz0, bz0 - s * 0.3), r.x0 + 2 + (q + 1) * uw - 0.6, 5.2, Math.max(bz0, bz0 - s * 0.3), sc)
    // arcade canopy
    box(t, r.x0 + 2 + q * uw, 3.5, Math.min(bz0, bz0 - s * 2.2), r.x0 + 2 + (q + 1) * uw - 0.1, 3.75, Math.max(bz0, bz0 - s * 2.2), c.clone().multiplyScalar(1.04))
  }
  // nose-in parking in front
  for (let q = 0; q < Math.floor((r.x1 - r.x0 - 4) / 2.7); q++) {
    if (hash(seed * 9 + q) < 0.62) car(t, r.x0 + 3 + q * 2.7, fz + s * 4.5, 'z', seed + q)
    box(t, r.x0 + 1.6 + q * 2.7, 0.1, Math.min(fz + s * 2, fz + s * 7), r.x0 + 1.72 + q * 2.7, 0.12, Math.max(fz + s * 2, fz + s * 7), KERB)
  }
}

function mosque(t: Tile, r: Rect, seed: number, box: BoxFn) {
  box(t, r.x0, 0, r.z0, r.x1, 0.12, r.z1, PAVE_LIGHT)
  const c = C('#f1ebdf')
  const w = r.x1 - r.x0
  const d = r.z1 - r.z0
  // low boundary wall
  const wh = 1.9
  box(t, r.x0, 0, r.z0, r.x1, wh, r.z0 + 0.3, c)
  box(t, r.x0, 0, r.z1 - 0.3, r.x1, wh, r.z1, c)
  box(t, r.x0, 0, r.z0 + 0.3, r.x0 + 0.3, wh, r.z1 - 0.3, c)
  box(t, r.x1 - 0.3, 0, r.z0 + 0.3, r.x1, wh, r.z1 - 0.3, c)
  // prayer hall
  const hx0 = r.x0 + 5
  const hx1 = r.x1 - 5
  const hz0 = r.z0 + d * 0.3
  const hz1 = r.z1 - 4
  box(t, hx0, 0, hz0, hx1, 8.5, hz1, c, K_VILLA)
  // crenellated parapet (Najdi triangles read as a serrated edge from the air)
  for (let x = hx0; x < hx1 - 0.6; x += 1.4) {
    box(t, x, 8.5, hz0, x + 0.7, 9.4, hz0 + 0.3, c)
    box(t, x, 8.5, hz1 - 0.3, x + 0.7, 9.4, hz1, c)
  }
  const cx = (hx0 + hx1) / 2
  const cz = (hz0 + hz1) / 2
  const dr = Math.min(hx1 - hx0, hz1 - hz0) * 0.3
  box(t, cx - dr - 0.4, 8.5, cz - dr - 0.4, cx + dr + 0.4, 10.2, cz + dr + 0.4, c)
  t.domes.push({ x: cx, y: 10.2, z: cz, sx: dr, sy: dr * 0.95, sz: dr, c: hash(seed) < 0.5 ? C('#f4f1ea') : C('#cfd8cf') })
  // minaret at the street corner: shaft, balcony, upper shaft, cap
  const mx = r.x0 + 3.5
  const mz = r.z0 + 3.5
  box(t, mx - 1.8, 0, mz - 1.8, mx + 1.8, 22, mz + 1.8, c, K_PLAIN)
  box(t, mx - 2.4, 22, mz - 2.4, mx + 2.4, 22.7, mz + 2.4, c.clone().multiplyScalar(1.02))
  box(t, mx - 1.25, 22.7, mz - 1.25, mx + 1.25, 28.5, mz + 1.25, c, K_PLAIN)
  t.cones.push({ x: mx, y: 30, z: mz, sx: 1.5, sy: 3, sz: 1.5, c: C('#d9d2c2') })
  // courtyard trees + a few cars
  for (let q = 0; q < 4; q++) tree(t, r.x0 + 8 + q * ((w - 16) / 3), r.z0 + d * 0.15, 1.6, seed + q)
  for (let q = 0; q < 5; q++) if (hash(seed * 4 + q) < 0.7) car(t, r.x0 + 9 + q * 2.8, r.z0 + 3.4, 'z', seed * 2 + q)
}

function park(t: Tile, r: Rect, seed: number, box: BoxFn) {
  box(t, r.x0, 0, r.z0, r.x1, 0.12, r.z1, PARK)
  const cx = (r.x0 + r.x1) / 2
  const cz = (r.z0 + r.z1) / 2
  box(t, r.x0, 0.12, cz - 1.2, r.x1, 0.15, cz + 1.2, PAVE_LIGHT)
  box(t, cx - 1.2, 0.12, r.z0, cx + 1.2, 0.15, r.z1, PAVE_LIGHT)
  box(t, cx - 7, 0.12, cz - 7, cx + 7, 0.16, cz + 7, PAVE_LIGHT)
  for (let q = 0; q < 26; q++) {
    const x = r.x0 + 3 + hash(seed * 3 + q * 1.3) * (r.x1 - r.x0 - 6)
    const z = r.z0 + 3 + hash(seed * 5 + q * 2.1) * (r.z1 - r.z0 - 6)
    if (Math.abs(x - cx) < 2.5 || Math.abs(z - cz) < 2.5) continue
    tree(t, x, z, 1.6 + hash(seed + q) * 1.3, seed + q * 3)
  }
}

function palm(t: Tile, x: number, z: number, s: number, seed: number) {
  t.palms.push({ x, y: 0, z, sx: s, sy: s * (0.9 + hash(seed * 1.3) * 0.3), sz: s, c: C('#ffffff'), ry: hash(seed * 2.7) * 6.28 })
}

/** a date-palm park: lawn, a grid of palms, paths and a few shade trees */
function palmPark(t: Tile, r: Rect, seed: number, box: BoxFn) {
  box(t, r.x0, 0, r.z0, r.x1, 0.12, r.z1, PARK)
  const cx = (r.x0 + r.x1) / 2
  box(t, cx - 1.6, 0.12, r.z0, cx + 1.6, 0.15, r.z1, PAVE_LIGHT)
  box(t, r.x0, 0.12, r.z0 + 1, r.x1, 0.15, r.z0 + 3, PAVE_LIGHT)
  for (let x = r.x0 + 5; x < r.x1 - 3; x += 8)
    for (let z = r.z0 + 7; z < r.z1 - 3; z += 8) {
      if (Math.abs(x - cx) < 3) continue
      palm(t, x + (hash(seed + x * 3.1 + z) - 0.5) * 1.5, z + (hash(seed + x + z * 2.3) - 0.5) * 1.5, 0.8 + hash(seed + x * z) * 0.35, seed + x + z * 7)
    }
}

/** the property's own superblock: car park behind the tower, tree groves on the flanks, palms on the street */
function siteGrounds(t: Tile, box: BoxFn) {
  const S = SITE
  // car park behind the tower: asphalt, bays, shade sails, cars
  const z0 = S.z0 + 5
  const z1 = -36
  box(t, S.x0 + 6, -0.02, z0, S.x1 - 6, 0.01, z1, ASPHALT)
  for (const rowZ of [z0 + 3, z1 - 8]) {
    for (let x = S.x0 + 10; x < S.x1 - 12; x += 2.7) {
      box(t, x, 0.01, rowZ, x + 0.12, 0.025, rowZ + 5.2, KERB)
      if (hash(x * 1.7 + rowZ) < 0.62) car(t, x + 1.35, rowZ + 2.6, 'z', x * 3 + rowZ)
    }
    for (let x = S.x0 + 10; x < S.x1 - 30; x += 26) t.boxes.push({ x: x + 12.5, y: 2.7, z: rowZ + 2.6, w: 24, h: 0.06, d: 5.6, c: SAIL, k: K_PLAIN, rx: rowZ < z0 + 5 ? -0.07 : 0.07 })
  }
  // tree groves on the flanks and a palm row along the street edges
  for (let q = 0; q < 34; q++) {
    const west = q % 2 === 0
    const x = west ? S.x0 + 6 + hash(q * 3.1) * 50 : S.x1 - 6 - hash(q * 3.1) * 28
    const z = -28 + hash(q * 5.7) * 76
    if (!west && x < 50) continue
    if (west && x > -50) continue
    tree(t, x, z, 1.5 + hash(q) * 1.2, 500 + q)
  }
  for (let x = S.x0 + 4; x < S.x1 - 2; x += 11) palm(t, x, S.z0 + 2.2, 0.9, 700 + x)
  for (let z = S.z0 + 8; z < S.z1 - 30; z += 11) {
    palm(t, S.x0 + 2.2, z, 0.9, 800 + z)
    palm(t, S.x1 - 2.2, z, 0.9, 900 + z)
  }
}

function operatorPlot(t: Tile, r: Rect, box: BoxFn) {
  box(t, r.x0, 0, r.z0, r.x1, 0.1, r.z1, PAVE_LIGHT)
  const cx = (r.x0 + r.x1) / 2
  const cz = (r.z0 + r.z1) / 2
  const c = C('#e6dccb')
  box(t, cx - 12, 0, cz - 9, cx + 12, 34, cz + 9, c, K_OFFICE)
  roof(t, { x0: cx - 12, x1: cx + 12, z0: cz - 9, z1: cz + 9, y: 34 }, c, 7.7, box, 3)
  box(t, cx - 16, 0, cz - 12, cx + 16, 5, cz + 12, c.clone().multiplyScalar(0.97), K_SHOP)
  for (let q = 0; q < 12; q++) car(t, r.x0 + 4 + q * 2.8, r.z1 - 4, 'z', 70 + q)
  for (let q = 0; q < 12; q++) if (q % 3) car(t, r.x0 + 4 + q * 2.8, r.z0 + 4, 'z', 90 + q)
}

function vendorPlot(t: Tile, r: Rect, box: BoxFn) {
  box(t, r.x0, 0, r.z0, r.x1, 0.1, r.z1, ASPHALT)
  const cx = (r.x0 + r.x1) / 2
  const cz = (r.z0 + r.z1) / 2
  const c = C('#ddd2bf')
  box(t, cx - 18, 0, cz - 11, cx + 18, 9, cz + 11, c, K_SHOP)
  roof(t, { x0: cx - 18, x1: cx + 18, z0: cz - 11, z1: cz + 11, y: 9 }, c, 3.3, box, 4)
  // service vans and cars
  for (let q = 0; q < 10; q++) car(t, r.x0 + 6 + q * 3.2, r.z0 + 4.5, 'z', 110 + q)
}

function govPlot(t: Tile, r: Rect, box: BoxFn) {
  box(t, r.x0, 0, r.z0, r.x1, 0.12, r.z1, PAVE_LIGHT)
  const cx = (r.x0 + r.x1) / 2
  const cz = (r.z0 + r.z1) / 2
  const c = C('#efe6d6')
  box(t, cx - 18, 0, cz - 12, cx + 18, 14, cz + 12, c, K_OFFICE)
  box(t, cx - 20, 14, cz - 14, cx + 20, 16, cz + 14, c.clone().multiplyScalar(1.03))
  t.domes.push({ x: cx, y: 16, z: cz, sx: 9, sy: 8, sz: 9, c: C('#f2ede4') })
  for (const dx of [-12, -6, 0, 6, 12]) t.tanks.push({ x: cx + dx, y: 7, z: cz + 13, sx: 0.6, sy: 14, sz: 0.6, c })
  for (let q = 0; q < 8; q++) tree(t, r.x0 + 4 + q * ((r.x1 - r.x0 - 8) / 7), r.z1 - 4, 1.8, 300 + q)
}

// ------------------------------------------------------------------ material
const VERT_PARS = /* glsl */ `
attribute float aKind;
varying vec3 vDWP; varying vec3 vDWN; varying float vKind; varying float vTop; varying float vSeed;
`
const FRAG_PARS = /* glsl */ `
uniform float uNight; uniform float uLit;
varying vec3 vDWP; varying vec3 vDWN; varying float vKind; varying float vTop; varying float vSeed;
float dh(float n){ return fract(sin(n * 127.1 + 31.7) * 43758.5453); }
float dh2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float dn(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(dh2(i), dh2(i + vec2(1.0, 0.0)), f.x), mix(dh2(i + vec2(0.0, 1.0)), dh2(i + vec2(1.0, 1.0)), f.x), f.y); }
// box-filtered periodic pulse: the fraction of [x - w/2, x + w/2] that falls inside [a, b] of each period
float pulseF(float x, float a, float b, float w){
  w = max(w, 1e-4);
  float x0 = x - 0.5 * w; float x1 = x + 0.5 * w;
  float F1 = floor(x1) * (b - a) + clamp(fract(x1) - a, 0.0, b - a);
  float F0 = floor(x0) * (b - a) + clamp(fract(x0) - a, 0.0, b - a);
  return (F1 - F0) / w;
}
`

/** district material: per-instance colour, facade windows from world position, roof tint, night lights */
function makeDistrictMaterial() {
  const m = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, metalness: 0, envMapIntensity: 0.4 })
  const uLit = { value: 0.3 }
  m.onBeforeCompile = (sh: WebGLProgramParametersWithUniforms) => {
    sh.uniforms.uNight = U.uNight
    sh.uniforms.uLit = uLit
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        {
          vec4 wp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
          vDWP = wp.xyz;
          vDWN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
          vKind = aKind;
          vec3 ip = instanceMatrix[3].xyz;
          float sy = length(instanceMatrix[1].xyz);
          vTop = ip.y + sy * 0.5;
          vSeed = fract(sin(dot(ip.xz, vec2(12.9898, 78.233))) * 43758.5453);
        }`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec3 dEmit = vec3(0.0);
        float dRough = 0.0;
        {
          // large, soft tonal variation (weathering) - low frequency only, nothing to shimmer
          float mac = dn(vDWP.xz * 0.06 + vDWP.y * 0.05) * 0.6 + dn(vDWP.xz * 0.21) * 0.4;
          diffuseColor.rgb *= 0.88 + 0.16 * mac;
          bool up = vDWN.y > 0.5;
          // grime / bounce occlusion at the foot of every wall and under parapets
          if (abs(vDWN.y) < 0.5) diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(0.0, 1.6, vDWP.y - 0.1)) * mix(0.86, 1.0, smoothstep(0.0, 0.5, vTop - vDWP.y));
          if (up && vKind > 0.5) {
            // roofs: waterproofing in light grey, white or sand, a little lighter than the walls
            float rk = dh(vSeed * 91.0);
            vec3 roofC = rk < 0.4 ? vec3(0.84, 0.82, 0.78) : rk < 0.7 ? vec3(0.9, 0.88, 0.84) : diffuseColor.rgb * 1.05;
            diffuseColor.rgb = mix(diffuseColor.rgb, roofC, 0.7);
          }
          if (!up && abs(vDWN.y) < 0.5 && vKind > 0.5) {
            float hc = abs(vDWN.x) > 0.5 ? vDWP.z : vDWP.x;
            float fh = 3.4; float sp = 3.2; float ww = 0.42; float wy0 = 0.3; float wy1 = 0.72;
            // villas: narrow, tall Najdi-style openings, set further apart
            if (vKind < 1.5) { sp = 3.8; ww = 0.26; wy0 = 0.22; wy1 = 0.8; }
            if (vKind > 1.5 && vKind < 2.5) { sp = 3.0; ww = 0.5; wy0 = 0.26; wy1 = 0.78; }
            if (vKind > 3.5) { sp = 1.6; ww = 0.82; wy0 = 0.12; wy1 = 0.92; }
            float fy = (vDWP.y - 0.35) / fh;
            float hx = hc / sp + vSeed * 7.0;
            float wfx = fwidth(hx);
            float wfy = fwidth(fy);
            float mx = pulseF(hx, 0.5 - ww * 0.5, 0.5 + ww * 0.5, wfx);
            float my = pulseF(fy, wy0, wy1, wfy);
            // shopfronts: a tall glazed ground floor, offices above
            float shopG = 0.0;
            if (vKind > 2.5 && vKind < 3.5) {
              shopG = (1.0 - smoothstep(3.3, 3.35, vDWP.y)) * step(0.4, vDWP.y);
              my = mix(my * step(4.6, vDWP.y), 1.0, shopG);
              mx = mix(mx, pulseF(hc / 5.0, 0.04, 0.96, fwidth(hc / 5.0)), shopG);
            }
            float inside = step(0.5, vDWP.y) * (1.0 - smoothstep(vTop - 1.25, vTop - 1.2, vDWP.y));
            float win = mx * my * inside;
            // villas: some bays are blank wall (stairs, bathrooms), so the facade is not a grid
            if (vKind < 1.5) {
              float keep = step(0.32, dh2(vec2(floor(hx), floor(fy)) + vSeed * 7.0));
              win *= mix(keep, 0.68, smoothstep(0.3, 0.7, max(wfx, wfy)));
            }
            vec3 glass = mix(vec3(0.16, 0.17, 0.18), vec3(0.3, 0.33, 0.36), 0.5 + 0.5 * vDWN.z);
            diffuseColor.rgb = mix(diffuseColor.rgb, glass, win * 0.9);
            dRough = win;
            // a slim cornice at every floor line and a lighter cap under the parapet
            float band = pulseF(fy, 0.0, 0.05, wfy) * step(0.6, vDWP.y) * step(vDWP.y, vTop - 1.3);
            diffuseColor.rgb *= 1.0 - 0.16 * band;
            float cap = smoothstep(vTop - 1.15, vTop - 1.1, vDWP.y) * (1.0 - smoothstep(vTop - 0.95, vTop - 0.9, vDWP.y));
            diffuseColor.rgb *= 1.0 + 0.08 * cap;
            // reveal shadow under each window row (reads as depth from the air)
            float sill = pulseF(fy, wy0 - 0.06, wy0, wfy) * mx * inside;
            diffuseColor.rgb *= 1.0 - 0.25 * sill;
            // night: some rooms lit; sub-pixel windows fade to their average so nothing sparkles
            float id = dh2(vec2(floor(hx), floor(fy)) + vSeed * 17.0);
            float on = step(id, uLit + shopG * 0.6);
            float far = smoothstep(0.25, 0.7, max(wfx, wfy));
            on = mix(on, uLit + shopG * 0.3, far);
            vec3 warm = mix(vec3(1.0, 0.52, 0.22), vec3(1.0, 0.72, 0.45), dh(id * 13.0));
            dEmit = warm * win * on * uNight * 0.6;
          }
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.32, dRough);`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += dEmit;')
  }
  m.customProgramCacheKey = () => 'district-v1'
  return { m, uLit }
}

/** a unit box without its bottom face (never seen: every box stands on the ground or a roof) */
function openBox() {
  const g = new BoxGeometry(1, 1, 1)
  const idx = Array.from(g.index!.array)
  // face order px, nx, py, ny, pz, nz - six indices each; drop ny
  g.setIndex([...idx.slice(0, 18), ...idx.slice(24)])
  return g
}

// ------------------------------------------------------------------ component
function fill(mesh: InstancedMesh, items: Box[] | Item[], isBox: boolean) {
  const o = new Object3D()
  const kinds = new Float32Array(items.length)
  items.forEach((it, i) => {
    if (isBox) {
      const b = it as Box
      o.position.set(b.x, b.y, b.z)
      o.rotation.set(b.rx ?? 0, b.ry ?? 0, 0)
      o.scale.set(b.w, b.h, b.d)
      kinds[i] = b.k
    } else {
      const b = it as Item
      o.position.set(b.x, b.y, b.z)
      o.rotation.set(0, b.ry ?? 0, 0)
      o.scale.set(b.sx, b.sy, b.sz)
    }
    o.updateMatrix()
    mesh.setMatrixAt(i, o.matrix)
    mesh.setColorAt(i, it.c)
  })
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  if (isBox) mesh.geometry.setAttribute('aKind', new InstancedBufferAttribute(kinds, 1))
  mesh.computeBoundingSphere()
  mesh.computeBoundingBox()
}

/** an irregular canopy: three overlapping lumpy spheres, smooth shaded */
function treeCrown() {
  const parts: BufferGeometry[] = []
  const lobes: [number, number, number, number][] = [
    [0, 0, 0, 1],
    [0.45, -0.15, 0.25, 0.72],
    [-0.4, -0.1, -0.3, 0.7],
  ]
  lobes.forEach(([ox, oy, oz, r], li) => {
    // detail 0: from the air a tree is ten pixels; three lumpy lobes keep the silhouette at 60 triangles
    const g = new IcosahedronGeometry(r, 0)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const y = p.getY(i)
      const z = p.getZ(i)
      const k = 0.86 + hash(Math.round(x * 40) * 7.1 + Math.round(y * 40) * 3.3 + Math.round(z * 40) + li * 9) * 0.26
      p.setXYZ(i, x * k + ox, y * k * 0.9 + oy, z * k + oz)
    }
    g.deleteAttribute('normal')
    g.deleteAttribute('uv')
    parts.push(mergeVertices(g))
  })
  const g = mergeGeometries(parts)!
  g.computeVertexNormals()
  return g
}

export function District({ avoid, trunk, frond }: { avoid: { x: number; z: number; r: number }[]; trunk: Material; frond: Material }) {
  const mobile = state.mobile
  const data = useMemo(() => buildDistrict(mobile || state.soft, avoid), [mobile, avoid])
  const mat = useMemo(makeDistrictMaterial, [])
  const extra = useMemo(() => {
    const pool = new MeshStandardMaterial({ color: '#4f9db0', roughness: 0.08, metalness: 0, envMapIntensity: 1.1 })
    const tank = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, envMapIntensity: 0.6 })
    const dome = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, envMapIntensity: 0.7 })
    const crown = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, envMapIntensity: 0.35 })
    const lamp = new MeshStandardMaterial({ color: '#d9d6d0', roughness: 0.5, emissive: new Color('#ffcf94'), emissiveIntensity: 0 })
    return {
      pool,
      tank,
      dome,
      crown,
      lamp,
      gPool: new BoxGeometry(1, 1, 1),
      gTank: new CylinderGeometry(1, 1, 1, 10, 1),
      gDome: new SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      gCone: new ConeGeometry(1, 1, 8, 1),
      gCrown: treeCrown(),
      gLamp: new BoxGeometry(1, 1, 1),
      gTrunk: (() => {
        const g = new CylinderGeometry(0.2, 0.3, 10, 6, 1, true)
        g.translate(0, 5, 0)
        return g
      })(),
      gFrond: state.soft ? palmCrown(new Vector3(0, 10.1, 0), 5, 2) : palmCrown(new Vector3(0, 10.1, 0), 7, 3),
      trunk,
      frond,
    }
  }, [trunk, frond])
  const lights = useMemo(() => {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(data.lights.pos, 3))
    g.setAttribute('color', new Float32BufferAttribute(data.lights.col, 3))
    const pm = new PointsMaterial({ size: 2.6, map: glowTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending, sizeAttenuation: true, toneMapped: false, fog: false, opacity: 0 })
    return { g, pm }
  }, [data])

  const casting = useRef(true)
  useFrame(() => {
    // the district only casts into the wide drone-shot shadow map: in the close frustum (+-62 m) a whole
    // 1.4 km tile was redrawn into the shadow map on every light refresh
    const cast = shadows && state.wideShadow
    if (cast !== casting.current && root.current) {
      casting.current = cast
      root.current.traverse((o) => {
        if ((o as InstancedMesh).isInstancedMesh && o.userData.caster) o.castShadow = cast
      })
    }
    // nothing of the district is seen from the basement service room: skip it there
    if (root.current) root.current.visible = !(state.s > CH.services + 0.16 && state.s < CH.network + 0.08)
    const n = sky.night
    mat.uLit.value = 0.14 + n * 0.16
    extra.lamp.emissiveIntensity = n * 3
    lights.pm.opacity = n
  })

  const root = useRef<Group>(null)
  useLayoutEffect(() => {
    // the district lives on layer 1: drawn by the main camera, skipped by the water mirror
    root.current?.traverse((o) => o.layers.set(1))
  }, [data])
  const shadows = !mobile
  return (
    <group ref={root}>
      {data.tiles.map((t, i) => (
        <TileMeshes key={i} t={t} mat={mat.m} extra={extra} shadows={shadows && t === data.tiles.find((q) => q.center)} />
      ))}
      <points geometry={lights.g} material={lights.pm} frustumCulled={false} />
    </group>
  )
}

type Extra = {
  pool: Material
  tank: Material
  dome: Material
  crown: Material
  lamp: Material
  gPool: BufferGeometry
  gTank: BufferGeometry
  gDome: BufferGeometry
  gCone: BufferGeometry
  gCrown: BufferGeometry
  gLamp: BufferGeometry
  gTrunk: BufferGeometry
  gFrond: BufferGeometry
  trunk: Material
  frond: Material
}

function TileMeshes({ t, mat, extra, shadows }: { t: Tile; mat: Material; extra: Extra; shadows: boolean }) {
  const boxGeo = useMemo(openBox, [])
  const refs = {
    boxes: useRef<InstancedMesh>(null),
    pools: useRef<InstancedMesh>(null),
    tanks: useRef<InstancedMesh>(null),
    domes: useRef<InstancedMesh>(null),
    cones: useRef<InstancedMesh>(null),
    crowns: useRef<InstancedMesh>(null),
    lamps: useRef<InstancedMesh>(null),
    trunks: useRef<InstancedMesh>(null),
    fronds: useRef<InstancedMesh>(null),
  }
  useLayoutEffect(() => {
    if (refs.boxes.current) fill(refs.boxes.current, t.boxes, true)
    if (refs.pools.current) fill(refs.pools.current, t.pools, false)
    if (refs.tanks.current) fill(refs.tanks.current, t.tanks, false)
    if (refs.domes.current) fill(refs.domes.current, t.domes, false)
    if (refs.cones.current) fill(refs.cones.current, t.cones, false)
    if (refs.crowns.current) fill(refs.crowns.current, t.crowns, false)
    if (refs.lamps.current) fill(refs.lamps.current, t.lamps, false)
    if (refs.trunks.current) fill(refs.trunks.current, t.palms, false)
    if (refs.fronds.current) fill(refs.fronds.current, t.palms, false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t])
  return (
    <>
      {t.boxes.length > 0 && <instancedMesh ref={refs.boxes} args={[boxGeo, mat, t.boxes.length]} castShadow={shadows} userData={{ caster: shadows }} receiveShadow />}
      {t.pools.length > 0 && <instancedMesh ref={refs.pools} args={[extra.gPool, extra.pool, t.pools.length]} receiveShadow />}
      {t.tanks.length > 0 && <instancedMesh ref={refs.tanks} userData={{ caster: shadows }} args={[extra.gTank, extra.tank, t.tanks.length]} castShadow={shadows} receiveShadow />}
      {t.domes.length > 0 && <instancedMesh ref={refs.domes} userData={{ caster: shadows }} args={[extra.gDome, extra.dome, t.domes.length]} castShadow={shadows} receiveShadow />}
      {t.cones.length > 0 && <instancedMesh ref={refs.cones} userData={{ caster: shadows }} args={[extra.gCone, extra.dome, t.cones.length]} castShadow={shadows} />}
      {t.crowns.length > 0 && <instancedMesh ref={refs.crowns} userData={{ caster: shadows }} args={[extra.gCrown, extra.crown, t.crowns.length]} castShadow={shadows} receiveShadow />}
      {t.lamps.length > 0 && <instancedMesh ref={refs.lamps} args={[extra.gLamp, extra.lamp, t.lamps.length]} />}
      {t.palms.length > 0 && <instancedMesh ref={refs.trunks} userData={{ caster: shadows }} args={[extra.gTrunk, extra.trunk, t.palms.length]} castShadow={shadows} />}
      {t.palms.length > 0 && <instancedMesh ref={refs.fronds} userData={{ caster: shadows }} args={[extra.gFrond, extra.frond, t.palms.length]} castShadow={shadows} />}
    </>
  )
}
