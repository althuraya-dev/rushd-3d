import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Color, MeshBasicMaterial, PlaneGeometry, PointLight } from 'three'
import { state, useVersion } from '../core/store'
import { CH } from '../core/chapters'
import { window4 } from '../core/math'
import { GeoBuilder } from './geom'
import { B, OFFICE } from './layout'
import type { Mats } from './materials'
import { leafCluster } from './plants'
import { invoicePaper, whenFontsReady } from './screens'
import { Laptop, Phone } from './Devices'
import { OfficeFurniture } from './Furniture'
import { moneyStep } from './story'
import { sky } from './timeOfDay'

const CEIL = B.lobbyH - B.slab // 6.5
const LAPTOP_URLS = ['/screens-hd/d-Finance.webp', '/screens-hd/d-Owners.webp']
const PHONE_URLS = ['/screens-hd/p-Finance.webp']

function buildLobby() {
  const floor = new GeoBuilder(2.4)
  const hole = B.shaftHalf + 0.05
  floor.span(-14.55, -0.02, -9.4, -hole, 0.02, B.winZ)
  floor.span(hole, -0.02, -9.4, 14.55, 0.02, B.winZ)
  floor.span(-hole, -0.02, -9.4, hole, 0.02, -hole)
  floor.span(-hole, -0.02, hole, hole, 0.02, B.winZ)

  const oak = new GeoBuilder(1.2)
  // slatted ceiling
  for (let x = -14.4; x < 14.4; x += 0.26) {
    // ceiling opens over the core shaft and the lift atrium behind the slot (z > 4.4)
    if (Math.abs(x) < hole + 0.1) {
      oak.span(x, CEIL - 0.16, -9.3, x + 0.07, CEIL - 0.02, -hole)
      oak.span(x, CEIL - 0.16, hole, x + 0.07, CEIL - 0.02, 4.4)
    } else if (Math.abs(x + 0.035) < 2.75) oak.span(x, CEIL - 0.16, -9.3, x + 0.07, CEIL - 0.02, 4.4)
    else oak.span(x, CEIL - 0.16, -9.3, x + 0.07, CEIL - 0.02, B.winZ - 0.1)
  }
  // fluted reception wall
  oak.span(-14.4, 0, -3.25, -4, CEIL - 0.16, -3.05)
  for (let x = -14.3; x < -4.1; x += 0.16) oak.span(x, 0.02, -3.05, x + 0.09, CEIL - 0.18, -2.98)
  // desk top
  oak.span(-11.2, 1.08, 0.4, -5.4, 1.14, 1.75)
  // stairs up to the office (the office furniture lives in Furniture.tsx)
  for (let i = 0; i < 12; i++) {
    const y = (i + 1) * (OFFICE.y / 12)
    oak.span(12.6, y - 0.06, -0.4 - i * 0.27, 14.2, y, -0.4 - (i + 1) * 0.27)
  }

  const stone = new GeoBuilder(2.4)
  // reception monolith
  stone.span(-11, 0, 0.5, -5.6, 1.08, 1.65)
  // mezzanine slab
  stone.span(OFFICE.x0, OFFICE.y - 0.3, OFFICE.z0, OFFICE.x1, OFFICE.y, OFFICE.z1)
  // planters
  for (const [x, z] of [
    [-13, 7.4],
    [12.8, 7.4],
    [-3.2, -6],
  ])
    stone.span(x - 0.7, 0, z - 0.7, x + 0.7, 0.75, z + 0.7)
  // lounge coffee table
  stone.span(7.6, 0, 4.4, 9.6, 0.38, 5.6)

  const fabric = new GeoBuilder(1)
  // two sofas facing each other + rug
  fabric.span(5.4, 0, 3.2, 11.6, 0.012, 6.8)
  fabric.span(6.8, 0.0, 2.6, 10.4, 0.42, 3.5)
  fabric.span(6.8, 0.42, 2.6, 10.4, 0.85, 2.85)
  fabric.span(6.8, 0.0, 6.5, 10.4, 0.42, 7.4)
  fabric.span(6.8, 0.42, 7.15, 10.4, 0.85, 7.4)

  const metal = new GeoBuilder(1)
  // pendant rods
  const pendants: [number, number, number][] = []
  for (let i = 0; i < 9; i++) {
    const a = i * 2.39
    const r = 0.3 + (i % 3) * 0.45
    const p: [number, number, number] = [8.6 + Math.cos(a) * r, 4.0 + (i % 4) * 0.45, 5 + Math.sin(a) * r]
    pendants.push(p)
    metal.span(p[0] - 0.006, p[1], p[2] - 0.006, p[0] + 0.006, CEIL - 0.16, p[2] + 0.006)
  }
  const glass = new GeoBuilder(1)
  glass.span(OFFICE.x0, OFFICE.y, OFFICE.z1 - 0.02, 12.4, OFFICE.y + 1.05, OFFICE.z1)
  glass.span(OFFICE.x0, OFFICE.y, OFFICE.z0, OFFICE.x0 + 0.02, OFFICE.y + 1.05, OFFICE.z1)

  return {
    floor: floor.build(),
    oak: oak.build(),
    stone: stone.build(),
    fabric: fabric.build(),
    metal: metal.build(),
    glass: glass.build(),
    pendants,
  }
}

export function Lobby({ m }: { m: Mats }) {
  const v = useVersion()
  const g = useMemo(buildLobby, [])
  const invoice = useMemo(invoicePaper, [])
  useEffect(() => {
    whenFontsReady(() => {
      invoice.draw()
    })
  }, [invoice, v])

  const pendantMat = useMemo(() => new MeshBasicMaterial({ color: new Color('#ffd6a0'), toneMapped: false }), [])
  const washMat = useMemo(() => new MeshBasicMaterial({ color: new Color('#ffd6a0'), toneMapped: false }), [])
  const invMat = useMemo(() => m.paper.clone(), [m])
  useEffect(() => {
    invMat.map = invoice.tex
    invMat.needsUpdate = true
  }, [invMat, invoice])
  const lampMat = useMemo(() => new MeshBasicMaterial({ color: new Color('#ffe2b8'), toneMapped: false }), [])
  const lobbyLight = useRef<PointLight>(null)
  const officeLight = useRef<PointLight>(null)
  const planter = useMemo(() => leafCluster(9, 1.6, 21), [])
  const logo = useMemo(() => new PlaneGeometry(3.2, 3.2 / 2.55), [])

  useFrame(() => {
    const s = state.s
    const n = sky.night
    pendantMat.color.setRGB(1, 0.8, 0.56).multiplyScalar((state.s < 0.9 ? 0.45 : 2.2) + n * 1.8)
    washMat.color.setRGB(1, 0.82, 0.6).multiplyScalar(1.2 + n * 1.5)
    lampMat.color.setRGB(1, 0.86, 0.66).multiplyScalar(0.85 + n * 1.1)
    if (lobbyLight.current) lobbyLight.current.intensity = 34 + n * 80
    const office = window4(s, CH.core + 0.7, CH.money + 0.1, CH.money + 0.95, CH.services + 0.05)
    if (officeLight.current) officeLight.current.intensity = 4 + office * 14
  })

  return (
    <group>
      <mesh geometry={g.floor} material={m.floorPolished} receiveShadow />
      <mesh geometry={g.oak} material={m.oakInt} receiveShadow castShadow />
      <mesh geometry={g.stone} material={m.stoneInt} receiveShadow castShadow />
      <mesh geometry={g.fabric} material={m.sofa} receiveShadow />
      <mesh geometry={g.metal} material={m.darkMetal} />
      <mesh geometry={g.glass} material={m.railGlass} renderOrder={2} />
      {/* brand wall */}
      <mesh geometry={logo} material={m.logoBrass} position={[-9.2, 3.9, -2.95]} />
      {/* wall wash */}
      <mesh material={washMat} position={[-9.2, CEIL - 0.2, -2.9]}>
        <boxGeometry args={[10, 0.03, 0.05]} />
      </mesh>
      {/* pendants */}
      {g.pendants.map((p, i) => (
        <mesh key={i} position={p} material={pendantMat}>
          <sphereGeometry args={[0.16, 16, 12]} />
        </mesh>
      ))}
      {/* planters */}
      {[
        [-13, 7.4],
        [12.8, 7.4],
        [-3.2, -6],
      ].map(([x, z]) => (
        <group key={x} position={[x, 0.75, z]}>
          <mesh material={m.trunk} position={[0, 0.8, 0]}>
            <cylinderGeometry args={[0.06, 0.1, 1.6, 7]} />
          </mesh>
          <mesh geometry={planter} material={m.olive} position={[0, 1.2, 0]} />
        </group>
      ))}
      {/* office: the real Rushd finance screens on a laptop and a phone */}
      <Laptop position={[7.9, 4.25, -6.95]} urls={LAPTOP_URLS} near={['money', 'core']} pick={() => (moneyStep(state.s) >= 4 ? 1 : 0)} />
      <group position={[8.72, 4.2505, -6.78]} rotation={[0, 0.2, 0]}>
        <Phone urls={PHONE_URLS} near={['money', 'core']} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} />
      </group>
      <mesh material={invMat} position={[7.15, 4.254, -6.78]} rotation={[-Math.PI / 2, 0, -0.18]}>
        <planeGeometry args={[0.21, 0.297]} />
      </mesh>
      <group position={[6.95, 4.25, -7.25]}>
        <mesh material={m.bronze} position={[0, 0.22, 0]}>
          <cylinderGeometry args={[0.012, 0.06, 0.44, 10]} />
        </mesh>
        <mesh material={lampMat} position={[0, 0.46, 0]}>
          <cylinderGeometry args={[0.08, 0.12, 0.14, 18, 1, true]} />
        </mesh>
      </group>
      <OfficeFurniture m={m} />
      <pointLight ref={lobbyLight} position={[4, 5.4, -1]} intensity={40} distance={34} decay={2} userData={{ keepLite: true }} />
      <pointLight ref={officeLight} position={[8, 6.0, -6.2]} intensity={4} distance={16} decay={2} />
    </group>
  )
}
