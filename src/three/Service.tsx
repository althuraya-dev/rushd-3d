import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Color, Group, MeshBasicMaterial, PointLight } from 'three'
import { state } from '../core/store'
import { CH } from '../core/chapters'
import { window4 } from '../core/math'
import { GeoBuilder } from './geom'
import { SERVICE } from './layout'
import type { Mats } from './materials'
import { Phone } from './Devices'
import { useServiceFurniture } from './Furniture'

const CLEANER_URLS = ['/screens-hd/p-Tasks.webp']
import { serviceStep } from './story'

const S = SERVICE

function buildService() {
  const conc = new GeoBuilder(3)
  conc.span(1.8, S.y0, S.z0, 2.0, S.y1, -2.0) // west wall (opening to the shaft)
  conc.span(S.x1, S.y0, S.z0, S.x1 + 0.2, S.y1, S.z1) // east
  conc.span(1.8, S.y0, S.z0 - 0.2, S.x1 + 0.2, S.y1, S.z0) // north
  conc.span(1.8, S.y0, S.z1, S.x1 + 0.2, S.y1, S.z1 + 0.2) // south
  conc.span(2.0, S.y1, -9.8, S.x1 + 0.2, S.y1 + 0.3, S.z1 + 0.2) // ceiling slab under lobby
  const floor = new GeoBuilder(3)
  floor.span(-2.0, S.y0 - 0.1, -2.0, 2.0, S.y0, 2.0)
  floor.span(2.0, S.y0 - 0.1, S.z0, S.x1, S.y0, S.z1)
  const metal = new GeoBuilder(1)
  // elevator doors frame
  metal.span(8.2, S.y0, S.z1 - 0.06, 8.28, S.y0 + 2.4, S.z1)
  metal.span(9.92, S.y0, S.z1 - 0.06, 10.0, S.y0 + 2.4, S.z1)
  metal.span(8.2, S.y0 + 2.4, S.z1 - 0.06, 10.0, S.y0 + 2.48, S.z1)
  const brushed = new GeoBuilder(1)
  brushed.span(8.28, S.y0, S.z1 - 0.04, 9.1, S.y0 + 2.4, S.z1 - 0.01)
  brushed.span(9.12, S.y0, S.z1 - 0.04, 9.92, S.y0 + 2.4, S.z1 - 0.01)
  // ladder
  for (const x of [12.9, 13.35]) metal.span(x - 0.02, S.y0, 0.9, x + 0.02, S.y0 + 2.2, 0.95)
  for (let y = S.y0 + 0.3; y < S.y0 + 2.1; y += 0.3) metal.span(12.9, y, 0.9, 13.35, y + 0.025, 0.95)
  const white = new GeoBuilder(1)
  // wall-mounted split AC (maintenance)
  white.span(S.x1 - 0.28, S.y0 + 2.75, -7.9, S.x1, S.y0 + 3.08, -6.5)
  return { conc: conc.build(), floor: floor.build(), metal: metal.build(), brushed: brushed.build(), white: white.build() }
}

export function Service({ m }: { m: Mats }) {
  const g = useMemo(buildService, [])
  const furn = useServiceFurniture(m)
  const strip = useMemo(() => new MeshBasicMaterial({ color: new Color('#f3f6ff').multiplyScalar(2.4), toneMapped: false }), [])
  const led = useMemo(() => new MeshBasicMaterial({ color: '#333', toneMapped: false }), [])
  const light = useRef<PointLight>(null)
  const cart = useRef<Group>(null)
  const room = useRef<Group>(null)

  useFrame(() => {
    const s = state.s
    const step = serviceStep(s)
    // visible during loading too, so its shaders compile before the journey starts
    const vis = (s > CH.money + 0.6 && s < CH.network + 0.2) || !state.loaded
    if (room.current) room.current.visible = vis
    const flash = step === 3 ? Math.max(0, 1 - Math.abs(((s - CH.services - 0.3) / 0.095) % 1 - 0.3) * 8) : 0
    if (light.current) light.current.intensity = vis ? 10 + flash * 60 : 0
    led.color.set(step >= 5 ? (step === 5 ? '#e2533b' : '#F8741B') : '#46d17f').multiplyScalar(2.5)
    if (cart.current) {
      // cart rolls toward the service elevator once the task is accepted
      const k = window4(s - CH.services, 0.5, 0.62, 2, 3)
      cart.current.position.set(6.8 + k * 2.2, S.y0, -3.6 + k * 3.6)
    }
  })

  return (
    <>
    <group ref={room}>
      <mesh geometry={g.conc} material={m.concrete} receiveShadow />
      <mesh geometry={g.floor} material={m.concreteFloor} receiveShadow />
      <mesh geometry={g.metal} material={m.darkMetal} />
      <mesh geometry={g.brushed} material={m.brushed} />
      <mesh geometry={g.white} material={m.white} />
      {furn.room}
      {[-7.2, -3.6, 0].map((z) => (
        <mesh key={z} material={strip} position={[8, S.y1 - 0.03, z]}>
          <boxGeometry args={[9, 0.03, 0.08]} />
        </mesh>
      ))}
      {/* operations display: the real Rushd task board, then vendors for the maintenance ticket */}
      {/* wall display removed (r11): it sat behind the chapter heading and duplicated the hand-held phone */}
      <mesh material={led} position={[S.x1 - 0.29, S.y0 + 2.8, -7.0]}>
        <boxGeometry args={[0.01, 0.03, 0.08]} />
      </mesh>
      {/* toolbox */}
      <mesh material={m.ink} position={[13.0, S.y0 + 0.15, -6.2]}>
        <boxGeometry args={[0.6, 0.3, 0.3]} />
      </mesh>
      <mesh material={m.bronze} position={[13.0, S.y0 + 0.33, -6.2]}>
        <boxGeometry args={[0.3, 0.03, 0.04]} />
      </mesh>
      {/* housekeeping cart */}
      <group ref={cart} position={[6.8, S.y0, -3.6]}>
        {furn.cart}
        {/* the cleaner's phone with the task and its photo proof */}
        <Phone urls={CLEANER_URLS} near={['services']} position={[-0.18, 0.98, 0.1]} rotation={[-Math.PI / 2, 0, 0.4]} />
      </group>
    </group>
    <pointLight ref={light} position={[8, S.y1 - 0.6, -4]} intensity={0} distance={16} decay={2} color="#f2f4ff" />
    </>
  )
}
