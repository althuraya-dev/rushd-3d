import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { Color, CylinderGeometry, InstancedMesh, MeshBasicMaterial, Object3D } from 'three'
import { hash } from '../core/math'
import { GeoBuilder, WindowBuilder } from './geom'
import {
  B,
  FRONT_BAYS_LEFT,
  FRONT_BAYS_RIGHT,
  FRONT_PIERS_LEFT,
  PIER_W,
  ROOF_Y,
  SIDE_BAYS,
  SIDE_PIERS,
  WIN_H,
  floorY,
  unitCode,
} from './layout'
import type { Mats } from './materials'
import { sky } from './timeOfDay'

const TOP = ROOF_Y + 1.6
/** lift atrium between the core corridor and the slot curtain wall */
const ATRIUM = { z0: 4.4 }
const UNIT12_FLOOR = 6

function buildTower() {
  const stone = new GeoBuilder(2.4)
  const oak = new GeoBuilder(1.2)
  const bronze = new GeoBuilder(1)
  const rail = new GeoBuilder(1)
  const slot = new GeoBuilder(1)
  const slabs = new GeoBuilder(3)
  const win = new WindowBuilder()
  const atrium = new GeoBuilder(2.4)
  const coves: number[] = []
  const downlights: [number, number, number][] = []
  let seedN = 0
  const seed = () => {
    seedN++
    return hash(seedN * 1.37)
  }

  const rightPiers = FRONT_PIERS_LEFT.map((x) => -x)
  const frontPiers = [...FRONT_PIERS_LEFT, ...rightPiers]

  // ---------- front & back piers (full height)
  for (const x of frontPiers) {
    const inner = Math.abs(Math.abs(x) - (B.slotHalf + PIER_W / 2)) < 0.01
    const z0 = inner ? B.slotZ : B.winZ
    stone.span(x - PIER_W / 2, 0, z0, x + PIER_W / 2, TOP, B.pierZ)
    stone.span(x - PIER_W / 2, 0, -B.pierZ, x + PIER_W / 2, TOP, -B.winZ - 0.4)
  }
  // side piers
  for (const z of SIDE_PIERS) {
    for (const sx of [-1, 1]) {
      stone.span(sx * 14.6, 0, z - 0.35, sx * 15.4, TOP, z + 0.35)
    }
  }

  const bays = [...FRONT_BAYS_LEFT.map((b, i) => ({ b, wing: 0, i })), ...FRONT_BAYS_RIGHT.map((b, i) => ({ b, wing: 1, i }))]

  // ---------- floors
  for (let k = 1; k <= B.floors + 1; k++) {
    const y = floorY(k)
    const isRoof = k === B.floors + 1
    // front balcony slabs / bands
    for (const { b } of bays) {
      stone.span(b[0], y - B.slab, B.winZ, b[1], y, B.balconyZ)
      if (!isRoof && k > 1) {
        // oak soffit under the balcony above
        oak.span(b[0] + 0.02, y - B.slab - 0.025, B.winZ, b[1] - 0.02, y - B.slab, B.balconyZ - 0.02)
        downlights.push([(b[0] + b[1]) / 2, y - B.slab - 0.03, (B.winZ + B.balconyZ) / 2])
      }
    }
    // back bands
    for (const { b } of bays) stone.span(b[0], y - B.slab, -B.winZ - 0.4 - 0.3, b[1], y, -B.winZ - 0.4)
    stone.span(-B.slotHalf, y - B.slab, -B.winZ - 0.7, B.slotHalf, y, -B.winZ - 0.4)
    // side bands
    for (const sx of [-1, 1]) stone.span(sx * 14.6, y - B.slab, -10, sx * 15.3, y, 10)
    // slot spandrel band (dark metal on the curtain wall)
    if (!isRoof) slot.span(-B.slotHalf, y - B.slab, B.slotZ, B.slotHalf, y, B.slotZ + 0.06)

    if (isRoof) break

    // balconies: glass balustrade + bronze cap, sliding timber louvre screens, planters
    for (const { b, wing, i } of bays) {
      rail.span(b[0] + 0.05, y, B.balconyZ - 0.1, b[1] - 0.05, y + 1.05, B.balconyZ - 0.08)
      bronze.span(b[0], y + 1.05, B.balconyZ - 0.13, b[1], y + 1.1, B.balconyZ - 0.05)
      // thin bronze shoe at the slab edge
      bronze.span(b[0], y - 0.02, B.balconyZ - 0.16, b[1], y + 0.06, B.balconyZ - 0.1)
      const isUnit12 = k === 6 && wing === 0 && (i === 1 || i === 2)
      if (isUnit12) continue
      const h = hash(k * 13.1 + wing * 7.7 + i * 3.3)
      // slim timber screens on some loggias only: they slide along the bay from floor to floor
      if (h > 0.42) {
        const pw = 0.86
        const side = (k + i + wing) % 2
        const slide = 0.05 + h * 0.5
        const x0 = side ? b[1] - pw - slide : b[0] + slide
        const zL = B.balconyZ - 0.42
        bronze.span(x0 - 0.015, y + WIN_H - 0.06, zL - 0.03, x0 + pw + 0.015, y + WIN_H - 0.02, zL + 0.03)
        for (let f = 0; f < 6; f++) {
          const fx = x0 + 0.03 + (f / 5) * (pw - 0.06)
          oak.span(fx - 0.014, y + 0.02, zL - 0.045, fx + 0.014, y + WIN_H - 0.06, zL + 0.045)
        }
      }
    }

    // windows: front (skip unit 12 which is a real room)
    for (const { b, wing, i } of bays) {
      const isUnit12 = k === 6 && wing === 0 && (i === 1 || i === 2)
      if (isUnit12) continue
      win.add((b[0] + b[1]) / 2, y + WIN_H / 2, B.winZ, b[1] - b[0], WIN_H, 'z+', seed(), unitCode(k, wing, i))
      // slim bronze frame standing proud of the glass (catches light, casts a fine shadow line)
      const fz0 = B.winZ - 0.01
      const fz1 = B.winZ + 0.06
      bronze.span(b[0], y, fz0, b[1], y + 0.07, fz1)
      bronze.span(b[0], y + WIN_H - 0.06, fz0, b[1], y + WIN_H, fz1)
      bronze.span(b[0], y, fz0, b[0] + 0.06, y + WIN_H, fz1)
      bronze.span(b[1] - 0.06, y, fz0, b[1], y + WIN_H, fz1)
    }
    // back windows
    for (const { b, wing, i } of bays) {
      win.add((b[0] + b[1]) / 2, y + WIN_H / 2, -B.winZ - 0.4, b[1] - b[0], WIN_H, 'z-', seed(), unitCode(k, 4 + wing, i))
    }
    win.add(0, y + WIN_H / 2, -B.winZ - 0.4, B.slotHalf * 2, WIN_H, 'z-', seed(), unitCode(k, 6, 0))
    // side windows + oak fins
    for (const sx of [-1, 1]) {
      SIDE_BAYS.forEach(([z0, z1], i) => {
        win.add(sx * 14.6, y + WIN_H / 2, (z0 + z1) / 2, z1 - z0, WIN_H, sx > 0 ? 'x+' : 'x-', seed(), unitCode(k, sx > 0 ? 3 : 2, i))
        // slim travertine fins: the side elevation reads as stone, not timber
        for (let f = 0; f < 3; f++) {
          const z = z0 + ((f + 0.5) / 3) * (z1 - z0)
          stone.span(sx * 15.1, y, z - 0.06, sx * 15.55, y + WIN_H, z + 0.06, 1.2)
        }
      })
    }
  }

  // ---------- slot curtain wall mullions
  for (const x of [-1.25, 0, 1.25]) bronze.span(x - 0.04, B.lobbyH, B.slotZ + 0.02, x + 0.04, ROOF_Y, B.slotZ + 0.14)

  // ---------- ground floor (lobby shell)
  // side + back walls at ground level
  for (const sx of [-1, 1]) {
    stone.span(sx * 14.55, 0, -10, sx * 14.95, B.lobbyH - B.slab, 10)
  }
  stone.span(-14.6, 0, -9.9, 14.6, B.lobbyH - B.slab, -9.4)
  // lobby glazing mullions (front)
  // the central bay is the open entrance (sliding doors parked aside), so the camera walks straight in
  for (let x = -14.3; x <= 14.31; x += 1.43) {
    if (Math.abs(x) < 1.0) continue
    bronze.span(x - 0.035, 0, B.winZ - 0.05, x + 0.035, B.lobbyH - B.slab, B.winZ + 0.05)
  }
  bronze.span(-14.3, 3.45, B.winZ - 0.05, -1.43, 3.55, B.winZ + 0.05)
  bronze.span(1.43, 3.45, B.winZ - 0.05, 14.3, 3.55, B.winZ + 0.05)
  bronze.span(-1.43, 3.0, B.winZ - 0.08, 1.43, 3.12, B.winZ + 0.08)
  bronze.span(-14.3, 0, B.winZ - 0.06, 14.3, 0.08, B.winZ + 0.06)
  // entrance canopy
  stone.span(-4.6, 4.7, B.winZ, 4.6, 5.05, 14.2)
  oak.span(-4.55, 4.67, B.winZ, 4.55, 4.7, 14.15)
  for (const x of [-3.4, -1.1, 1.1, 3.4]) downlights.push([x, 4.65, 12.2])

  // ---------- roof: parapets
  // roof slab with the core opening
  const hr = B.shaftHalf + 0.25
  stone.span(-15, ROOF_Y, -10, -hr, ROOF_Y + B.slab, 10)
  stone.span(hr, ROOF_Y, -10, 15, ROOF_Y + B.slab, 10)
  stone.span(-hr, ROOF_Y, -10, hr, ROOF_Y + B.slab, -hr)
  stone.span(-hr, ROOF_Y, hr, hr, ROOF_Y + B.slab, 10)
  stone.span(-15, ROOF_Y + B.slab, -10, 15, ROOF_Y + 1.6, -9.7)
  for (const sx of [-1, 1]) stone.span(sx * 14.7, ROOF_Y + B.slab, -10, sx * 15, ROOF_Y + 1.6, 9.0)
  stone.span(-15, ROOF_Y + B.slab, B.balconyZ - 0.8, 15, ROOF_Y + 0.75, B.balconyZ)
  rail.span(-14.6, ROOF_Y + 0.75, B.balconyZ - 0.37, 14.6, ROOF_Y + 1.7, B.balconyZ - 0.34)
  bronze.span(-14.6, ROOF_Y + 1.7, B.balconyZ - 0.42, 14.6, ROOF_Y + 1.75, B.balconyZ - 0.29)
  // roof deck infill between the old façade line and the deeper loggia edge
  stone.span(-15, ROOF_Y, 10, 15, ROOF_Y + B.slab, B.balconyZ - 0.8)

  // ---------- interior floor slabs (visible from the core shaft ride)
  for (let k = 1; k <= B.floors; k++) {
    const y = floorY(k)
    const y0 = y - B.slab
    slabs.span(-14.4, y0, -9.4, -2.6, y, 8.9)
    slabs.span(2.6, y0, -9.4, 14.4, y, 8.9)
    slabs.span(-2.6, y0, -9.4, 2.6, y, -2.2)
    // the slot behind the curtain wall is a lift atrium: only a landing lip remains
    slabs.span(-2.6, y0, 2.2, 2.6, y, ATRIUM.z0 + 0.55)
  }

  // ---------- lift atrium behind the slot curtain wall (ridden by the camera)
  const aTop = ROOF_Y
  for (const sx of [-1, 1]) atrium.span(sx * 2.6 - 0.15, B.lobbyH - B.slab, ATRIUM.z0, sx * 2.6 + 0.15, aTop, B.slotZ)
  for (let k = 1; k <= B.floors; k++) {
    const y = floorY(k)
    const landing = k === UNIT12_FLOOR
    if (landing) {
      // opening into the floor-6 corridor
      atrium.span(-2.6, y + 2.5, ATRIUM.z0 - 0.15, 2.6, y + B.floorH - B.slab, ATRIUM.z0)
      atrium.span(-2.6, y, ATRIUM.z0 - 0.15, -1.35, y + 2.5, ATRIUM.z0)
      atrium.span(1.35, y, ATRIUM.z0 - 0.15, 2.6, y + 2.5, ATRIUM.z0)
      for (const x of [-1.35, 1.35]) bronze.span(x - 0.04, y, ATRIUM.z0 - 0.02, x + 0.04, y + 2.54, ATRIUM.z0 + 0.04)
      bronze.span(-1.39, y + 2.5, ATRIUM.z0 - 0.02, 1.39, y + 2.56, ATRIUM.z0 + 0.04)
    } else {
      atrium.span(-2.6, y - B.slab, ATRIUM.z0 - 0.15, 2.6, y + B.floorH - B.slab, ATRIUM.z0)
      // lift landing doors (closed) on every other storey
      bronze.span(-0.95, y, ATRIUM.z0, 0.95, y + 2.4, ATRIUM.z0 + 0.03)
      bronze.span(-0.012, y, ATRIUM.z0 + 0.02, 0.012, y + 2.4, ATRIUM.z0 + 0.05)
    }
    // landing lip edge: a bronze nosing that catches light as the lift passes
    bronze.span(-2.45, y - 0.08, ATRIUM.z0 + 0.5, 2.45, y + 0.02, ATRIUM.z0 + 0.58)
    // linear cove light under each landing
    coves.push(y - B.slab - 0.02)
  }
  // lift guide rails on the side walls
  for (const sx of [-1, 1]) for (const z of [ATRIUM.z0 + 1.0, B.slotZ - 0.6]) bronze.span(sx * 2.45 - 0.03, B.lobbyH - B.slab, z - 0.05, sx * 2.45 + 0.03, aTop, z + 0.05)

  return {
    stone: stone.build(),
    oak: oak.build(),
    bronze: bronze.build(),
    rail: rail.build(),
    slot: slot.build(),
    slabs: slabs.build(),
    atrium: atrium.build(),
    windows: win.build(),
    downlights,
    coves,
  }
}

export function Tower({ m }: { m: Mats }) {
  const g = useMemo(buildTower, [])
  const lightMat = useMemo(() => new MeshBasicMaterial({ color: new Color('#ffd6a0'), toneMapped: false }), [])
  const dl = useRef<InstancedMesh>(null)
  const slotPlane = useMemo(() => {
    const h = ROOF_Y - B.lobbyH
    return { h, y: B.lobbyH + h / 2 }
  }, [])

  useLayoutEffect(() => {
    const o = new Object3D()
    g.downlights.forEach((p, i) => {
      o.position.set(p[0], p[1], p[2])
      o.updateMatrix()
      dl.current!.setMatrixAt(i, o.matrix)
    })
    dl.current!.instanceMatrix.needsUpdate = true
  }, [g])

  useFrame(() => {
    const n = sky.night
    lightMat.color.setRGB(1.0, 0.78, 0.55).multiplyScalar(0.22 + n * 5.9)
    m.soffit.emissiveIntensity = n * 0.55
  })

  const dlGeo = useMemo(() => new CylinderGeometry(0.09, 0.09, 0.02, 12), [])

  return (
    <group>
      <mesh geometry={g.stone} material={m.stone} castShadow receiveShadow />
      <mesh geometry={g.oak} material={m.soffit} castShadow receiveShadow />
      <mesh geometry={g.bronze} material={m.bronze} castShadow />
      <mesh geometry={g.rail} material={m.railGlass} renderOrder={2} />
      <mesh geometry={g.slot} material={m.darkMetal} />
      <mesh geometry={g.slabs} material={m.concrete} receiveShadow />
      <mesh geometry={g.atrium} material={m.stoneInt} />
      {g.coves.map((y) => (
        <mesh key={y} position={[0, y, ATRIUM.z0 + 0.4]} material={lightMat}>
          <boxGeometry args={[4.6, 0.02, 0.05]} />
        </mesh>
      ))}
      <mesh geometry={g.windows} material={m.window} castShadow receiveShadow />
      {/* slot curtain wall */}
      <mesh position={[0, slotPlane.y, B.slotZ]} material={m.slotGlass}>
        <planeGeometry args={[B.slotHalf * 2, slotPlane.h]} />
      </mesh>
      {/* lobby front glazing */}
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[sx * 7.865, (B.lobbyH - B.slab) / 2, B.winZ]} material={m.glass} renderOrder={3}>
          <planeGeometry args={[12.87, B.lobbyH - B.slab]} />
        </mesh>
      ))}
      <mesh position={[0, (3.12 + B.lobbyH - B.slab) / 2, B.winZ]} material={m.glass} renderOrder={3}>
        <planeGeometry args={[2.86, B.lobbyH - B.slab - 3.12]} />
      </mesh>
      <instancedMesh ref={dl} args={[dlGeo, lightMat, g.downlights.length]} frustumCulled={false} />
    </group>
  )
}
