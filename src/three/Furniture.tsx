import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { state } from '../core/store'
import { GeoBuilder } from './geom'
import { OFFICE, SERVICE } from './layout'
import { ContactShadows, Plant } from './Contact'
import type { Mats } from './materials'

/**
 * Round 6: believable furniture for the two rooms the camera holds on longest
 * (the finance office on the mezzanine and the housekeeping room below the lobby).
 * Everything is merged per material or instanced, so the rooms stay a handful of draw calls.
 */

/** deterministic pseudo-random */
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

const rbox = (w: number, h: number, d: number, r: number, x: number, y: number, z: number, rotY = 0, rotX = 0) => {
  const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4))
  if (rotX) g.applyMatrix4(new Matrix4().makeRotationX(rotX))
  if (rotY) g.applyMatrix4(new Matrix4().makeRotationY(rotY))
  g.translate(x, y, z)
  return g
}
const cyl = (rt: number, rb: number, h: number, x: number, y: number, z: number, seg = 14, rotZ = 0, rotX = 0) => {
  const g = new CylinderGeometry(rt, rb, h, seg)
  if (rotZ) g.applyMatrix4(new Matrix4().makeRotationZ(rotZ))
  if (rotX) g.applyMatrix4(new Matrix4().makeRotationX(rotX))
  g.translate(x, y, z)
  return g
}

/** an instanced set of boxes with per-instance colour (books, towels, bottles…) */
function Instances({ items, geometry, material }: { items: { m: Matrix4; c: Color }[]; geometry: BufferGeometry; material: MeshStandardMaterial }) {
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const im = ref.current
    if (!im) return
    items.forEach((it, i) => {
      im.setMatrixAt(i, it.m)
      im.setColorAt(i, it.c)
    })
    im.instanceMatrix.needsUpdate = true
    if (im.instanceColor) im.instanceColor.needsUpdate = true
    im.computeBoundingSphere()
  }, [items])
  return <instancedMesh ref={ref} args={[geometry, material, items.length]} castShadow={false} receiveShadow />
}

const o3 = new Object3D()
const mat4 = (x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0, rz = 0) => {
  o3.position.set(x, y, z)
  o3.rotation.set(0, ry, rz)
  o3.scale.set(sx, sy, sz)
  o3.updateMatrix()
  return o3.matrix.clone()
}

// ------------------------------------------------------------------------------------------- office

const BOOK_TONES = ['#e9e1d2', '#d8cdb9', '#b9a283', '#8f7a62', '#6e5b4a', '#a4513a', '#7d3f2f', '#5c6b57', '#3e4a45', '#2f2b28', '#c9a46a', '#efe9df', '#94896f']

function buildOffice() {
  const Y = OFFICE.y // 3.5
  const oak = new GeoBuilder(1.2)
  const oakDark = new GeoBuilder(1.2)
  const metal = new GeoBuilder(1)
  const fabric = new GeoBuilder(1)
  const leather = new GeoBuilder(1)
  const ceramic = new GeoBuilder(1)

  // ---- built-in bookcase on the back wall (x 4.2..12.2), oak carcass, darker back, closed base
  const X0 = 4.2
  const X1 = 12.2
  const ZB = -9.36 // back panel face
  const ZF = -8.94 // front face
  const TOP = 6.32
  oakDark.span(X0, Y, ZB - 0.03, X1, TOP, ZB) // back panel
  oak.span(X0 - 0.04, Y, ZB - 0.03, X0, TOP + 0.04, ZF) // ends
  oak.span(X1, Y, ZB - 0.03, X1 + 0.04, TOP + 0.04, ZF)
  oak.span(X0 - 0.04, TOP, ZB - 0.03, X1 + 0.04, TOP + 0.04, ZF + 0.02) // crown
  const bays = 5
  const bw = (X1 - X0) / bays
  for (let i = 1; i < bays; i++) oak.span(X0 + i * bw - 0.018, Y + 0.78, ZB, X0 + i * bw + 0.018, TOP, ZF)
  // closed cabinet: plinth, doors with shadow gaps, a top slab that overhangs a little
  oakDark.span(X0, Y, ZB, X1, Y + 0.08, ZF - 0.04)
  oak.span(X0 - 0.02, Y + 0.76, ZB, X1 + 0.02, Y + 0.8, ZF + 0.03)
  const doors = 10
  const dw = (X1 - X0) / doors
  for (let i = 0; i < doors; i++) {
    const a = X0 + i * dw + 0.004
    const b = X0 + (i + 1) * dw - 0.004
    oak.add(rbox(b - a, 0.66, 0.022, 0.004, (a + b) / 2, Y + 0.08 + 0.34, ZF - 0.01), false)
    // slim bronze pull near the meeting edge of each pair
    const hx = i % 2 === 0 ? b - 0.05 : a + 0.05
    metal.add(rbox(0.012, 0.16, 0.018, 0.005, hx, Y + 0.62, ZF + 0.012), false)
  }
  // shelves above the cabinet
  const shelfYs = [Y + 0.8, Y + 1.42, Y + 2.02, Y + 2.62]
  for (const sy of shelfYs.slice(1)) oak.span(X0, sy - 0.03, ZB, X1, sy, ZF - 0.01)
  // concealed LED under each shelf (thin warm strip)
  const strips: [number, number][] = shelfYs.slice(1).map((sy) => [sy - 0.035, ZF - 0.06])

  // books, binder boxes and a few objects, bay by bay
  const r = rng(7)
  const books: { m: Matrix4; c: Color }[] = []
  const tones = BOOK_TONES.map((c) => new Color(c))
  for (let bi = 0; bi < bays; bi++) {
    for (let si = 0; si < 3; si++) {
      const sy = shelfYs[si]
      const room = shelfYs[si + 1] - sy - 0.04
      let x = X0 + bi * bw + 0.04
      const xEnd = X0 + (bi + 1) * bw - 0.04
      // each shelf: one or two runs of books, a horizontal stack, sometimes an object
      const objectAt = r() < 0.55 ? X0 + bi * bw + bw * (0.25 + r() * 0.5) : -1
      let run = 0
      while (x < xEnd - 0.03) {
        if (objectAt > 0 && Math.abs(x - objectAt) < 0.16) {
          x += 0.34
          continue
        }
        if (r() < 0.05 && run > 4) {
          // a short gap ends the run
          x += 0.08 + r() * 0.12
          run = 0
          continue
        }
        if (r() < 0.07) {
          // a horizontal stack of 3–5 books
          const n = 3 + Math.floor(r() * 3)
          const w = 0.2 + r() * 0.06
          let y = sy
          for (let k = 0; k < n; k++) {
            const t = 0.025 + r() * 0.02
            books.push({ m: mat4(x + w / 2, y + t / 2, ZB + 0.13, w, t, 0.15 + r() * 0.05, (r() - 0.5) * 0.12), c: tones[Math.floor(r() * tones.length)].clone().multiplyScalar(0.85 + r() * 0.25) })
            y += t
          }
          x += w + 0.02
          run = 0
          continue
        }
        const w = 0.022 + r() * 0.03
        const h = Math.min(room, 0.19 + r() * 0.13)
        const d = 0.15 + r() * 0.07
        // the last book of a run sometimes leans on its neighbour
        const lean = run > 6 && r() < 0.12 ? 0.22 : 0
        books.push({ m: mat4(x + w / 2 + lean * h * 0.5, sy + (h / 2) * Math.cos(lean), ZB + 0.03 + d / 2, w, h, d, 0, -lean), c: tones[Math.floor(r() * tones.length)].clone().multiplyScalar(0.8 + r() * 0.3) })
        x += w + (lean ? h * 0.25 : 0.002)
        run++
        if (lean) {
          x += 0.06
          run = 0
        }
      }
      if (objectAt > 0) {
        // ceramic vessel (lathe) or a small stack box
        const kind = Math.floor(r() * 3)
        if (kind < 2) {
          const hh = 0.18 + r() * 0.12
          const pts = [
            new Vector2(0.0, 0),
            new Vector2(0.05, 0),
            new Vector2(0.075, hh * 0.25),
            new Vector2(0.07, hh * 0.6),
            new Vector2(0.03, hh * 0.9),
            new Vector2(0.034, hh),
          ]
          const lg = new LatheGeometry(pts, 20)
          lg.translate(objectAt, sy, ZB + 0.16)
          ceramic.add(lg, false)
        } else {
          oakDark.add(rbox(0.22, 0.12, 0.18, 0.01, objectAt, sy + 0.06, ZB + 0.14), false)
        }
      }
    }
  }

  // ---- desk: solid oak top with eased edges on two slab legs, a modesty panel and a drawer pedestal
  const DX = 7.9
  const DZ = -6.95
  oak.add(rbox(2.5, 0.045, 1.05, 0.012, DX, 4.2275, DZ), false)
  for (const lx of [DX - 1.15, DX + 1.15]) oak.add(rbox(0.05, 0.705, 0.94, 0.008, lx, Y + 0.3525, DZ), false)
  oak.span(DX - 1.12, Y + 0.32, DZ - 0.42, DX + 1.12, 4.2, DZ - 0.4)
  oakDark.add(rbox(0.46, 0.6, 0.62, 0.01, DX + 0.78, Y + 0.33, DZ + 0.05), false)
  for (const dy of [0.17, 0.37, 0.55]) metal.add(rbox(0.16, 0.012, 0.016, 0.005, DX + 0.78, Y + dy + 0.03, DZ + 0.365), false)
  // leather desk pad under the laptop
  leather.add(rbox(0.86, 0.004, 0.44, 0.002, DX - 0.05, 4.2515, DZ + 0.02), false)

  // ---- task chair: five-star base on casters, gas column, upholstered seat and curved back, arms
  const CX = 7.9
  const CZ = -5.86
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3
    const g = rbox(0.3, 0.035, 0.05, 0.012, CX + Math.cos(a) * 0.15, Y + 0.075, CZ + Math.sin(a) * 0.15, -a)
    metal.add(g, false)
    const sg = new SphereGeometry(0.028, 10, 8)
    sg.translate(CX + Math.cos(a) * 0.29, Y + 0.03, CZ + Math.sin(a) * 0.29)
    metal.add(sg, false)
  }
  metal.add(cyl(0.024, 0.03, 0.36, CX, Y + 0.27, CZ), false)
  metal.add(rbox(0.3, 0.03, 0.3, 0.01, CX, Y + 0.45, CZ), false)
  fabric.add(rbox(0.5, 0.085, 0.48, 0.035, CX, Y + 0.5, CZ), false)
  // back: two rounded pieces, slightly reclined, curving around the sitter
  fabric.add(rbox(0.48, 0.5, 0.06, 0.03, CX, Y + 0.86, CZ + 0.27, 0, -0.12), false)
  metal.add(rbox(0.04, 0.34, 0.03, 0.012, CX, Y + 0.62, CZ + 0.27, 0, -0.12), false)
  for (const ax of [-0.27, 0.27]) {
    metal.add(rbox(0.03, 0.2, 0.03, 0.01, CX + ax, Y + 0.6, CZ + 0.02), false)
    leather.add(rbox(0.06, 0.03, 0.26, 0.012, CX + ax, Y + 0.71, CZ - 0.01), false)
  }

  // ---- reading corner: lounge chair, side table, floor lamp, rug
  const LX = 11.6
  const LZ = -5.4
  fabric.add(rbox(0.82, 0.2, 0.78, 0.07, LX, Y + 0.3, LZ), false) // seat
  fabric.add(rbox(0.82, 0.55, 0.16, 0.07, LX, Y + 0.55, LZ - 0.33), false) // back
  for (const ax of [-0.38, 0.38]) fabric.add(rbox(0.12, 0.34, 0.76, 0.05, LX + ax, Y + 0.38, LZ), false)
  for (const [ox, oz] of [[-0.34, -0.3], [0.34, -0.3], [-0.34, 0.32], [0.34, 0.32]]) oakDark.add(cyl(0.018, 0.014, 0.2, LX + ox, Y + 0.1, LZ + oz, 8), false)
  oak.add(cyl(0.24, 0.24, 0.03, 10.85, Y + 0.52, -4.9, 28), false)
  oak.add(cyl(0.03, 0.05, 0.5, 10.85, Y + 0.25, -4.9, 10), false)
  metal.add(cyl(0.012, 0.012, 1.5, 12.25, Y + 0.75, -4.75, 8), false)
  metal.add(cyl(0.16, 0.16, 0.015, 12.25, Y + 0.008, -4.75, 20), false)
  const lampShade: [number, number, number] = [12.25, Y + 1.55, -4.75]
  // vase with dried stems on the side table
  ceramic.add(new LatheGeometry([new Vector2(0, 0), new Vector2(0.06, 0), new Vector2(0.08, 0.1), new Vector2(0.05, 0.22), new Vector2(0.04, 0.26)], 18).translate(10.85, Y + 0.535, -4.9), false)
  const rugA = { x: DX, z: DZ + 0.55, w: 3.2, d: 2.3 }

  return {
    oak: oak.build(),
    oakDark: oakDark.build(),
    metal: metal.build(),
    fabric: fabric.build(),
    leather: leather.build(),
    ceramic: ceramic.build(),
    books,
    strips,
    lampShade,
    rug: rugA,
  }
}

export function OfficeFurniture({ m }: { m: Mats }) {
  const g = useMemo(buildOffice, [])
  // (lite software-rendered mode: plain boxes, 12 triangles instead of 108 per book)
  const bookGeo = useMemo(() => (state.soft ? new BoxGeometry(1, 1, 1) : new RoundedBoxGeometry(1, 1, 1, 1, 0.08)), [])
  const mats = useMemo(() => {
    const bookMat = new MeshStandardMaterial({ roughness: 0.78, envMapIntensity: 0.4, map: m.linen.map, color: '#ffffff' })
    const leather = new MeshStandardMaterial({ color: '#3a2a20', roughness: 0.55, envMapIntensity: 0.5 })
    const fabric = m.sofa.clone()
    fabric.color = new Color('#8a7a68')
    const ceramic = new MeshStandardMaterial({ color: '#e8dfd2', roughness: 0.35, envMapIntensity: 0.7 })
    const oakDark = m.oakInt.clone()
    oakDark.color = new Color('#8e6f55')
    const rug = new MeshStandardMaterial({ map: m.linen.map, normalMap: m.linen.normalMap, color: '#cdbfa9', roughness: 1, envMapIntensity: 0.3 })
    const shade = new MeshStandardMaterial({ color: '#f4e7d2', emissive: new Color('#ffcf94'), emissiveIntensity: 1.4, roughness: 0.9, side: 2 })
    const led = m.warmLight
    return { bookMat, leather, fabric, ceramic, oakDark, rug, shade, led }
  }, [m])
  return (
    <group>
      <mesh geometry={g.oak} material={m.oakInt} castShadow receiveShadow />
      <mesh geometry={g.oakDark} material={mats.oakDark} receiveShadow />
      <mesh geometry={g.metal} material={m.bronze} />
      <mesh geometry={g.fabric} material={mats.fabric} castShadow receiveShadow />
      <mesh geometry={g.leather} material={mats.leather} receiveShadow />
      <mesh geometry={g.ceramic} material={mats.ceramic} receiveShadow />
      <Instances items={g.books} geometry={bookGeo} material={mats.bookMat} />
      {g.strips.map(([y, z], i) => (
        <mesh key={i} material={mats.led} position={[8.2, y, z]}>
          <boxGeometry args={[7.9, 0.008, 0.012]} />
        </mesh>
      ))}
      <mesh material={mats.shade} position={g.lampShade}>
        <cylinderGeometry args={[0.13, 0.17, 0.24, 24, 1, true]} />
      </mesh>
      <mesh material={mats.rug} position={[g.rug.x, OFFICE.y + 0.006, g.rug.z]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[g.rug.w, g.rug.d]} />
      </mesh>
      <ContactShadows
        items={[
          { x: 7.9, y: OFFICE.y + 0.014, z: -6.95, w: 2.5, d: 1.05 },
          { x: 7.9, y: OFFICE.y + 0.014, z: -5.86, w: 0.62, d: 0.62 },
          { x: 11.6, y: OFFICE.y + 0.014, z: -5.4, w: 0.9, d: 0.85 },
        ]}
      />
      <Plant m={m} x={13.6} y={OFFICE.y} z={-8.9} s={1.25} />
    </group>
  )
}

// ------------------------------------------------------------------------------------------- service room

const TOWEL_TONES = ['#f6f3ee', '#efe9df', '#e7e1d6', '#f8f8f6', '#d9d4cb', '#c9c2b6']
const BOTTLE_TONES = ['#f2f2ef', '#d7e0e2', '#9fb7ba', '#6f8f95', '#e9e2d4', '#c8d3cf']

function buildService() {
  const S = SERVICE
  const Y = S.y0
  const chrome = new GeoBuilder(1)
  const white = new GeoBuilder(1)
  const dark = new GeoBuilder(1)
  const glass = new GeoBuilder(1)
  const basket = new GeoBuilder(0.6)
  const r = rng(11)
  const towels: { m: Matrix4; c: Color }[] = []
  const bottles: { m: Matrix4; c: Color }[] = []
  const towelTones = TOWEL_TONES.map((c) => new Color(c))
  const bottleTones = BOTTLE_TONES.map((c) => new Color(c))

  // ---- three chrome wire shelving units along the north wall
  const units = [3.0, 5.05, 7.1]
  const UW = 1.9
  const UD = 0.56
  const Z0 = -9.52
  const levels = [0.16, 0.6, 1.04, 1.48, 1.92]
  for (const ux of units) {
    for (const [px, pz] of [[ux, Z0], [ux + UW, Z0], [ux, Z0 + UD], [ux + UW, Z0 + UD]]) chrome.add(cyl(0.013, 0.013, 2.1, px, Y + 1.05, pz, 10), false)
    for (const ly of levels) {
      const y = Y + ly
      // front/back lips and wire deck
      chrome.span(ux, y - 0.03, Z0 - 0.008, ux + UW, y, Z0 + 0.008)
      chrome.span(ux, y - 0.03, Z0 + UD - 0.008, ux + UW, y, Z0 + UD + 0.008)
      for (let wx = ux + 0.03; wx < ux + UW; wx += 0.045) chrome.span(wx - 0.0035, y - 0.006, Z0, wx + 0.0035, y, Z0 + UD)
      for (const zz of [Z0 + UD * 0.33, Z0 + UD * 0.66]) chrome.span(ux, y - 0.012, zz - 0.003, ux + UW, y - 0.006, zz + 0.003)
    }
    // contents: folded towels in stacks, sheet bundles, baskets, bottles
    levels.forEach((ly, li) => {
      if (li === 0) {
        // floor level: two lidded bins
        white.add(rbox(0.5, 0.36, 0.44, 0.03, ux + 0.4, Y + ly + 0.18, Z0 + 0.27), false)
        white.add(rbox(0.5, 0.36, 0.44, 0.03, ux + 1.2, Y + ly + 0.18, Z0 + 0.27), false)
        return
      }
      const kind = (Math.floor(ux) + li) % 3
      if (li === levels.length - 1 || kind === 2) {
        // baskets with bottles in front
        for (let k = 0; k < 3; k++) {
          const bx = ux + 0.33 + k * 0.62
          const bw = 0.5
          const bh = 0.22
          const y = Y + ly
          basket.span(bx - bw / 2, y, Z0 + 0.06, bx + bw / 2, y + 0.012, Z0 + 0.46)
          basket.span(bx - bw / 2, y, Z0 + 0.06, bx + bw / 2, y + bh, Z0 + 0.075)
          basket.span(bx - bw / 2, y, Z0 + 0.445, bx + bw / 2, y + bh, Z0 + 0.46)
          basket.span(bx - bw / 2, y, Z0 + 0.06, bx - bw / 2 + 0.015, y + bh, Z0 + 0.46)
          basket.span(bx + bw / 2 - 0.015, y, Z0 + 0.06, bx + bw / 2, y + bh, Z0 + 0.46)
          // bottles standing in the basket
          for (let q = 0; q < 4; q++) {
            const h = 0.2 + r() * 0.08
            bottles.push({ m: mat4(bx - 0.17 + q * 0.11, y + h / 2 + 0.012, Z0 + 0.26 + (r() - 0.5) * 0.1, 0.075, h, 0.075), c: bottleTones[Math.floor(r() * bottleTones.length)] })
          }
        }
        return
      }
      // towel stacks
      let x = ux + 0.08
      while (x < ux + UW - 0.38) {
        const w = 0.34 + r() * 0.04
        const n = 3 + Math.floor(r() * 4)
        const tone = towelTones[Math.floor(r() * towelTones.length)]
        let y = Y + ly
        for (let k = 0; k < n; k++) {
          const t = 0.055 + r() * 0.012
          towels.push({ m: mat4(x + w / 2 + (r() - 0.5) * 0.02, y + t / 2, Z0 + 0.27 + (r() - 0.5) * 0.02, w, t, 0.3 + (kind ? 0.08 : 0), (r() - 0.5) * 0.05), c: tone })
          y += t
        }
        x += w + 0.05
      }
    })
  }

  // ---- laundry: four front-loaders, two dryers stacked on the end pair, a folding counter
  const machines: [number, number][] = [[10.4, 0], [11.1, 0], [11.8, 0], [12.5, 0], [11.8, 1], [12.5, 1]]
  const MZ = -9.22
  for (const [mx, lvl] of machines) {
    const y = Y + 0.43 + lvl * 0.87
    white.add(rbox(0.64, 0.85, 0.62, 0.025, mx, y, MZ), false)
    dark.add(rbox(0.6, 0.11, 0.01, 0.004, mx, y + 0.33, MZ + 0.31), false) // control panel
    chrome.add(cyl(0.025, 0.025, 0.012, mx + 0.2, y + 0.33, MZ + 0.318, 16, 0, Math.PI / 2), false) // dial
    const ring = new TorusGeometry(0.19, 0.026, 10, 36)
    ring.translate(mx, y - 0.03, MZ + 0.32)
    chrome.add(ring, false)
    glass.add(cyl(0.175, 0.175, 0.02, mx, y - 0.03, MZ + 0.315, 32, 0, Math.PI / 2), false)
  }
  // folding counter over the free pair
  white.add(rbox(1.44, 0.04, 0.66, 0.01, 10.75, Y + 0.9, MZ), false)
  // ---- housekeeping cart, rebuilt: frame, three shelves, linen bag, caddy with bottles
  const cart = new GeoBuilder(1)
  const cartWhite = new GeoBuilder(1)
  const cartBag = new GeoBuilder(1)
  for (const sy of [0.16, 0.56, 0.96]) cart.add(rbox(1.15, 0.03, 0.52, 0.01, 0, sy, 0), false)
  for (const [px, pz] of [[-0.56, -0.24], [0.56, -0.24], [-0.56, 0.24], [0.56, 0.24]]) {
    cart.add(cyl(0.015, 0.015, 1.0, px, 0.56, pz, 8), false)
    const w = new CylinderGeometry(0.05, 0.05, 0.03, 14)
    w.applyMatrix4(new Matrix4().makeRotationX(Math.PI / 2))
    w.translate(px, 0.05, pz)
    cart.add(w, false)
  }
  cart.add(cyl(0.014, 0.014, 0.5, -0.62, 1.0, 0, 8, 0, Math.PI / 2), false) // push handle
  // linen bag hanging at the end
  const bag = new SphereGeometry(0.3, 18, 12)
  bag.scale(0.75, 1.15, 0.85)
  bag.translate(0.78, 0.58, 0)
  cartBag.add(bag, false)
  // folded linen and a caddy
  for (let k = 0; k < 4; k++) cartWhite.add(rbox(0.42, 0.06, 0.32, 0.025, -0.25, 0.6 + k * 0.065, 0.02), false)
  for (let k = 0; k < 3; k++) cartWhite.add(rbox(0.42, 0.06, 0.32, 0.025, -0.25, 0.2 + k * 0.065, 0.02), false)
  cartWhite.add(rbox(0.36, 0.14, 0.24, 0.015, 0.28, 1.05, 0), false)
  for (let q = 0; q < 3; q++) cartWhite.add(cyl(0.035, 0.035, 0.2, 0.18 + q * 0.1, 1.12, 0, 10), false)

  return {
    chrome: chrome.build(),
    white: white.build(),
    dark: dark.build(),
    glass: glass.build(),
    basket: basket.build(),
    towels,
    bottles,
    cart: cart.build(),
    cartWhite: cartWhite.build(),
    cartBag: cartBag.build(),
  }
}

export function useServiceFurniture(m: Mats) {
  const g = useMemo(buildService, [])
  const mats = useMemo(() => {
    const chrome = new MeshStandardMaterial({ color: '#c9c7c2', metalness: 0.95, roughness: 0.28, envMapIntensity: 1.0 })
    const appliance = new MeshStandardMaterial({ color: '#f1f0ec', roughness: 0.32, envMapIntensity: 0.8 })
    const dark = new MeshStandardMaterial({ color: '#1e1e1f', roughness: 0.3, metalness: 0.2 })
    const glass = new MeshStandardMaterial({ color: '#2d3438', roughness: 0.06, metalness: 0.2, envMapIntensity: 1.6 })
    const basket = new MeshStandardMaterial({ map: m.linen.map, color: '#a58964', roughness: 0.9 })
    const towel = new MeshStandardMaterial({ map: m.linen.map, normalMap: m.linen.normalMap, color: '#ffffff', roughness: 0.98, envMapIntensity: 0.4 })
    const bottle = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, envMapIntensity: 0.6 })
    const bag = new MeshStandardMaterial({ map: m.linen.map, color: '#d9d2c4', roughness: 1 })
    return { chrome, appliance, dark, glass, basket, towel, bottle, bag }
  }, [m])
  const towelGeo = useMemo(() => new RoundedBoxGeometry(1, 1, 1, 2, 0.12), [])
  const bottleGeo = useMemo(() => {
    const pts = [new Vector2(0, 0), new Vector2(0.5, 0), new Vector2(0.5, 0.72), new Vector2(0.26, 0.86), new Vector2(0.2, 1), new Vector2(0, 1)]
    return new LatheGeometry(pts, 14).translate(0, -0.5, 0)
  }, [])
  const room = (
    <group>
      <mesh geometry={g.chrome} material={mats.chrome} />
      <mesh geometry={g.white} material={mats.appliance} receiveShadow />
      <mesh geometry={g.dark} material={mats.dark} />
      <mesh geometry={g.glass} material={mats.glass} />
      <mesh geometry={g.basket} material={mats.basket} />
      <Instances items={g.towels} geometry={towelGeo} material={mats.towel} />
      <Instances items={g.bottles} geometry={bottleGeo} material={mats.bottle} />
      {/* grounding under the shelving and the laundry row; a plant by the lift */}
      <ContactShadows
        items={[
          ...[3.0, 5.05, 7.1].map((ux) => ({ x: ux + 0.95, y: SERVICE.y0 + 0.008, z: -9.24, w: 1.95, d: 0.62 })),
          { x: 11.45, y: SERVICE.y0 + 0.008, z: -9.22, w: 2.85, d: 0.68 },
        ]}
      />
      <Plant m={m} x={10.6} y={SERVICE.y0} z={1.2} s={1.1} />
    </group>
  )
  const cart = (
    <group>
      <mesh geometry={g.cart} material={mats.chrome} />
      <mesh geometry={g.cartWhite} material={mats.towel} />
      <mesh geometry={g.cartBag} material={mats.bag} />
    </group>
  )
  return { room, cart }
}
