import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Color, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PointLight, DoubleSide } from 'three'
import { state, useVersion } from '../core/store'
import { CH } from '../core/chapters'
import { clamp, lerp, window4 } from '../core/math'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { GeoBuilder } from './geom'
import { drapeGeometry } from './drape'
import { B, CORRIDOR, UNIT12 } from './layout'
import type { Mats } from './materials'
import { lockScreen, plaque, tvScreen, whenFontsReady } from './screens'
import { heroSignal, unitState } from './story'
import { sky } from './timeOfDay'
import { Phone } from './Devices'
import { ContactShadows, Plant } from './Contact'

const GUEST_URLS = ['/screens-hd/p-AccessControl.webp', '/screens-hd/p-Messages.webp']

const Y = UNIT12.y0
const X0 = UNIT12.x0
const X1 = UNIT12.x1
const Z0 = UNIT12.z0
const Z1 = UNIT12.z1
const DOOR_X0 = UNIT12.doorX - 0.5
const DOOR_X1 = UNIT12.doorX + 0.5
const DOOR_H = 2.3
const BAY1 = [-10.367, -7.133]
const BAY2 = [-6.433, -3.2]

function buildShell() {
  const plaster = new GeoBuilder(3)
  const oak = new GeoBuilder(1.2)
  const bronze = new GeoBuilder(1)
  const H = 3.0
  // room
  plaster.span(X0 - 0.25, Y, Z0, X0, Y + H, Z1)
  plaster.span(X1, Y, Z0, X1 + 0.25, Y + H, Z1)
  plaster.span(X0 - 0.25, Y, Z0 - 0.2, DOOR_X0, Y + H, Z0)
  plaster.span(DOOR_X1, Y, Z0 - 0.2, X1 + 0.25, Y + H, Z0)
  plaster.span(DOOR_X0, Y + DOOR_H, Z0 - 0.2, DOOR_X1, Y + H, Z0)
  plaster.span(-7.133, Y, 8.6, -6.433, Y + H, Z1)
  plaster.span(X0 - 0.25, Y + H - 0.05, Z0 - 0.2, X1 + 0.25, Y + H, Z1)
  oak.span(X0, Y, Z0, X1, Y + 0.02, Z1)
  // corridor
  const CH_ = 2.8
  plaster.span(CORRIDOR.x0, Y, CORRIDOR.z0 - 0.2, -2.0, Y + CH_, CORRIDOR.z0)
  // south wall, opened at the lift atrium landing
  plaster.span(X1 + 0.25, Y, Z0 - 0.2, -1.35, Y + CH_, Z0)
  plaster.span(1.35, Y, Z0 - 0.2, CORRIDOR.x1, Y + CH_, Z0)
  plaster.span(-1.35, Y + 2.5, Z0 - 0.2, 1.35, Y + CH_, Z0)
  plaster.span(CORRIDOR.x0 - 0.2, Y, CORRIDOR.z0 - 0.2, CORRIDOR.x0, Y + CH_, Z0)
  plaster.span(CORRIDOR.x1, Y, CORRIDOR.z0, CORRIDOR.x1 + 0.2, Y + CH_, Z0)
  plaster.span(CORRIDOR.x0, Y + CH_, CORRIDOR.z0 - 0.2, CORRIDOR.x1, Y + CH_ + 0.05, Z0)
  plaster.span(X0 - 0.25, Y + CH_, Z0 - 0.2, X1 + 0.25, Y + H, Z0)
  oak.span(CORRIDOR.x0, Y, CORRIDOR.z0, CORRIDOR.x1, Y + 0.02, Z0)
  // door frames
  for (const x of [DOOR_X0, DOOR_X1]) bronze.span(x - 0.04, Y, Z0 - 0.24, x + 0.04, Y + DOOR_H + 0.04, Z0 + 0.02)
  bronze.span(DOOR_X0 - 0.04, Y + DOOR_H, Z0 - 0.24, DOOR_X1 + 0.04, Y + DOOR_H + 0.06, Z0 + 0.02)
  // window frames
  for (const [a, b] of [BAY1, BAY2]) {
    bronze.span(a, Y, Z1 - 0.06, b, Y + 0.06, Z1 + 0.04)
    bronze.span(a, Y + 2.94, Z1 - 0.06, b, Y + 3.0, Z1 + 0.04)
    bronze.span(a, Y, Z1 - 0.06, a + 0.05, Y + 3.0, Z1 + 0.04)
    bronze.span(b - 0.05, Y, Z1 - 0.06, b, Y + 3.0, Z1 + 0.04)
  }
  bronze.span((BAY1[0] + BAY1[1]) / 2 - 0.025, Y, Z1 - 0.06, (BAY1[0] + BAY1[1]) / 2 + 0.025, Y + 3, Z1 + 0.04)
  // furniture: bed, nightstands, console, headboard
  const furn = new GeoBuilder(1.2)
  furn.span(X0 + 0.02, Y + 0.35, 5.15, X0 + 0.08, Y + 1.55, 8.05) // headboard panel
  for (let z = 5.2; z < 8.0; z += 0.12) furn.span(X0 + 0.08, Y + 0.35, z, X0 + 0.12, Y + 1.55, z + 0.07)
  furn.span(X0 + 0.1, Y + 0.08, 5.6, X0 + 2.25, Y + 0.38, 7.6) // bed base
  furn.span(X0 + 0.1, Y, 5.1, X0 + 0.6, Y + 0.5, 5.5) // nightstands
  furn.span(X0 + 0.1, Y, 7.7, X0 + 0.6, Y + 0.5, 8.1)
  furn.span(X1 - 0.42, Y + 0.3, 5.7, X1, Y + 0.62, 7.5) // console
  const linen = new GeoBuilder(1)
  // soft furnishings with rounded edges (mattress, pillows)
  const rb = (w: number, h: number, d: number, r: number, x: number, y: number, z: number, rotY = 0) => {
    const g = new RoundedBoxGeometry(w, h, d, 3, r)
    if (rotY) g.rotateY(rotY)
    g.translate(x, y, z)
    linen.add(g)
  }
  rb(2.05, 0.24, 1.92, 0.07, X0 + 1.175, Y + 0.49, 6.6)
  rb(0.42, 0.17, 0.68, 0.075, X0 + 0.45, Y + 0.69, 6.2, 0.05)
  rb(0.42, 0.17, 0.68, 0.075, X0 + 0.45, Y + 0.69, 7.0, -0.04)
  rb(0.3, 0.14, 0.5, 0.06, X0 + 0.68, Y + 0.68, 6.6, 0.1)
  const sofa = new GeoBuilder(1)
  sofa.span(X0 + 0.9, Y + 0.02, 5.0, X0 + 3.6, Y + 0.036, 8.2) // rug (sits on the oak floor, whose top is Y + 0.02)
  // armchair
  sofa.span(-4.6, Y + 0.2, 7.6, -3.75, Y + 0.45, 8.45)
  sofa.span(-4.6, Y + 0.45, 8.3, -3.75, Y + 0.95, 8.5)
  sofa.span(-4.7, Y + 0.2, 7.6, -4.6, Y + 0.7, 8.5)
  sofa.span(-3.75, Y + 0.2, 7.6, -3.65, Y + 0.7, 8.5)
  return {
    plaster: plaster.build(),
    oak: oak.build(),
    bronze: bronze.build(),
    furn: furn.build(),
    linen: linen.build(),
    sofa: sofa.build(),
  }
}

export function Unit({ m }: { m: Mats }) {
  const v = useVersion()
  const g = useMemo(buildShell, [])
  // draped bedding: the duvet folded back from the pillows, rolling over the sides and the foot
  const duvetGeo = useMemo(() => drapeGeometry(1.5, 0.97, 0.27, { radius: 0.075, wrinkle: 0.011, seed: 2 }), [])
  const runnerGeo = useMemo(() => drapeGeometry(0.42, 0.995, 0.2, { radius: 0.08, wrinkle: 0.006, seed: 5, nx: 20 }), [])
  const duvetMat = useMemo(() => {
    const c = m.linen.clone()
    c.side = DoubleSide
    return c
  }, [m])
  const runnerMat = useMemo(() => {
    const c = m.sofa.clone()
    c.side = DoubleSide
    c.color.set('#8c7663')
    return c
  }, [m])
  const tv = useMemo(tvScreen, [])
  const lock = useMemo(lockScreen, [])
  const plate = useMemo(() => plaque('١٢'), [])
  const plate11 = useMemo(() => plaque('١١'), [])
  useEffect(() => {
    whenFontsReady(() => {
      tv.draw()
      lock.draw('off', true)
      plate.draw()
      plate11.draw()
    })
  }, [tv, lock, plate, plate11, v])

  const door = useRef<Group>(null)
  const slide = useRef<Mesh>(null)
  const duvet = useRef<Mesh>(null)
  const suitcase = useRef<Group>(null)
  const cart = useRef<Group>(null)
  const light = useRef<PointLight>(null)
  const tvMesh = useRef<Mesh>(null)
  const ledMat = useMemo(() => new MeshBasicMaterial({ color: '#333', toneMapped: false }), [])
  const lampMat = useMemo(() => new MeshBasicMaterial({ color: new Color('#ffd8a8'), toneMapped: false }), [])
  const coveMat = useMemo(() => new MeshBasicMaterial({ color: new Color('#ffd8a8'), toneMapped: false }), [])
  const tvMat = useMemo(() => new MeshBasicMaterial({ map: tv.tex, toneMapped: false }), [tv])
  const lockMat = useMemo(() => new MeshBasicMaterial({ map: lock.tex, toneMapped: false }), [lock])
  const plateMat = useMemo(() => new MeshStandardMaterial({ map: plate.tex, roughness: 0.5 }), [plate])
  const plate11Mat = useMemo(() => new MeshStandardMaterial({ map: plate11.tex, roughness: 0.5 }), [plate11])
  const curtainMat = useMemo(() => {
    const c = m.linen.clone()
    c.transparent = true
    c.opacity = 0.82
    c.side = DoubleSide
    return c
  }, [m])
  const roomGroup = useRef<Group>(null)

  useFrame(() => {
    const s = state.s
    const st = unitState(s)
    const near = s > CH.access - 0.2 && s < CH.night + 0.3
    if (roomGroup.current) roomGroup.current.visible = true
    if (door.current) door.current.rotation.y = -st.door * 1.6
    if (slide.current) slide.current.position.x = (BAY2[0] + -4.8) / 2 - st.slide * 1.55
    lock.draw(st.lockLed)
    const led = st.lockLed === 'open' ? '#46d17f' : st.lockLed === 'expired' ? '#e2533b' : st.lockLed === 'code' ? '#F8741B' : '#2a2a2a'
    ledMat.color.set(led).multiplyScalar(st.lockLed === 'off' ? 1 : 2.5)
    if (duvet.current) {
      const mess = st.bedMessy
      // slept-in: the duvet is pushed down toward the foot and bunches up a little
      duvet.current.rotation.y = mess * 0.025
      duvet.current.position.x = X0 + 0.74 + mess * 0.3
      duvet.current.scale.set(1 - mess * 0.22, 1 + mess * 0.35, 1)
    }
    if (suitcase.current) {
      suitcase.current.visible = st.suitcase > 0.02
      suitcase.current.scale.setScalar(Math.max(0.001, st.suitcase))
    }
    if (cart.current) {
      cart.current.visible = st.cart > 0.02
      cart.current.position.z = lerp(3.0, 5.25, clamp(st.cart * 1.2))
    }
    if (tvMesh.current) tvMesh.current.material = st.tvOn > 0.5 ? tvMat : m.screenOff

    // lighting: hero highlight (seen from outside), stay (warm), cleaning (cool), ready (soft)
    const hero = heroSignal(s, state.heroClock).highlight
    const nightOutside = sky.night
    const warm = Math.max(st.roomLights, st.readyLights * 0.55, hero * 0.9, window4(s - CH.night, 0, 0.3, 0.9, 1.0) * 0.8)
    const cool = st.cleaningLights
    const flash = Math.min(1, st.flash)
    if (light.current) {
      light.current.intensity = near || hero > 0 ? 9 * warm + 8 * cool + 90 * flash + 1.2 : 0
      light.current.color.setRGB(1, lerp(0.72, 0.93, cool) + flash * 0.1, lerp(0.48, 0.84, cool) + flash * 0.3)
    }
    lampMat.color.setRGB(1, 0.82, 0.62).multiplyScalar(0.3 + warm * 3.2)
    coveMat.color.setRGB(1, lerp(0.8, 0.98, cool), lerp(0.6, 0.95, cool)).multiplyScalar(0.25 + Math.max(warm, cool) * 2.6 + nightOutside * 0.2)
  })

  return (
    <group ref={roomGroup}>
      <mesh geometry={g.plaster} material={m.plaster} receiveShadow />
      <mesh geometry={g.oak} material={m.oakInt} receiveShadow />
      <mesh geometry={g.bronze} material={m.bronze} />
      <mesh geometry={g.furn} material={m.oakInt} castShadow receiveShadow />
      <mesh geometry={g.linen} material={m.linen} receiveShadow />
      <mesh geometry={g.sofa} material={m.sofa} receiveShadow />
      {/* grounding: soft contact shadows under the bed, nightstands, console and armchair */}
      <ContactShadows
        items={[
          { x: X0 + 1.2, y: Y + 0.04, z: 6.6, w: 2.25, d: 2.15 },
          { x: X0 + 0.35, y: Y + 0.025, z: 5.3, w: 0.55, d: 0.45 },
          { x: X0 + 0.35, y: Y + 0.025, z: 7.9, w: 0.55, d: 0.45 },
          { x: X1 - 0.21, y: Y + 0.025, z: 6.6, w: 0.5, d: 1.9 },
          { x: -4.17, y: Y + 0.04, z: 8.05, w: 0.95, d: 0.95 },
        ]}
      />
      <Plant m={m} x={X0 + 0.42} y={Y + 0.02} z={4.78} s={1.1} />
      {/* duvet (rumples during the stay) */}
      <mesh ref={duvet} material={duvetMat} position={[X0 + 0.74, Y + 0.645, 6.6]} geometry={duvetGeo} castShadow receiveShadow />
      {/* bed runner across the foot */}
      <mesh material={runnerMat} position={[X0 + 1.78, Y + 0.668, 6.6]} geometry={runnerGeo} receiveShadow />
      {/* bedside lamps */}
      {[5.3, 7.9].map((z) => (
        <group key={z} position={[X0 + 0.35, Y + 0.5, z]}>
          <mesh material={m.bronze} position={[0, 0.18, 0]}>
            <cylinderGeometry args={[0.02, 0.06, 0.36, 10]} />
          </mesh>
          <mesh material={lampMat} position={[0, 0.45, 0]}>
            <cylinderGeometry args={[0.11, 0.15, 0.22, 20, 1, true]} />
          </mesh>
        </group>
      ))}
      {/* side table */}
      <mesh material={m.stoneInt} position={[-4.15, Y + 0.27, 7.2]}>
        <cylinderGeometry args={[0.22, 0.22, 0.54, 24]} />
      </mesh>
      {/* the guest's phone on its stand: entry code, then messages with the host */}
      <group position={[-4.08, Y + 0.545, 7.15]} rotation-y={-2.45}>
        <mesh material={m.darkMetal} position={[0, 0.006, -0.012]}>
          <boxGeometry args={[0.06, 0.012, 0.07]} />
        </mesh>
        <Phone urls={GUEST_URLS} near={['unit', 'access']} pick={() => (state.s - CH.unit < 0.2 ? 0 : 1)} position={[0, 0.074, 0]} rotation={[-0.26, 0, 0]} />
      </group>
      {/* cove light */}
      <mesh material={coveMat} position={[(X0 + X1) / 2, Y + 2.92, Z0 + 0.12]}>
        <boxGeometry args={[X1 - X0 - 0.2, 0.03, 0.04]} />
      </mesh>
      <mesh material={coveMat} position={[X0 + 0.12, Y + 2.92, (Z0 + Z1) / 2]}>
        <boxGeometry args={[0.04, 0.03, Z1 - Z0 - 0.3]} />
      </mesh>
      {/* corridor light line */}
      <mesh material={coveMat} position={[(CORRIDOR.x0 + CORRIDOR.x1) / 2, Y + 2.78, (CORRIDOR.z0 + CORRIDOR.z1) / 2]}>
        <boxGeometry args={[CORRIDOR.x1 - CORRIDOR.x0 - 0.6, 0.02, 0.08]} />
      </mesh>
      {/* TV */}
      <mesh material={m.darkMetal} position={[X1 - 0.03, Y + 1.5, 6.6]}>
        <boxGeometry args={[0.04, 0.78, 1.36]} />
      </mesh>
      <mesh ref={tvMesh} material={m.screenOff} position={[X1 - 0.056, Y + 1.5, 6.6]} rotation-y={-Math.PI / 2}>
        <planeGeometry args={[1.3, 0.73]} />
      </mesh>
      {/* plant */}
      <mesh material={m.plantPot} position={[X0 + 0.45, Y + 0.25, 8.55]}>
        <cylinderGeometry args={[0.22, 0.18, 0.5, 16]} />
      </mesh>
      <mesh material={m.leaves} position={[X0 + 0.45, Y + 0.5, 8.55]} scale={0.9}>
        <sphereGeometry args={[0.45, 8, 6]} />
      </mesh>
      {/* curtains */}
      {[BAY1[0] + 0.32, BAY1[1] - 0.32, BAY2[0] + 0.32].map((x) => (
        <mesh key={x} material={curtainMat} position={[x, Y + 1.48, Z1 - 0.18]}>
          <planeGeometry args={[0.6, 2.9]} />
        </mesh>
      ))}
      {/* windows: real glass (fixed bay 1 + fixed/sliding bay 2) */}
      <mesh material={m.glass} position={[(BAY1[0] + BAY1[1]) / 2, Y + 1.5, Z1]} renderOrder={3}>
        <planeGeometry args={[BAY1[1] - BAY1[0], 3.0]} />
      </mesh>
      <mesh material={m.glass} position={[(-4.8 + BAY2[1]) / 2, Y + 1.5, Z1]} renderOrder={3}>
        <planeGeometry args={[BAY2[1] - -4.8, 3.0]} />
      </mesh>
      <mesh ref={slide} material={m.glass} position={[(BAY2[0] + -4.8) / 2, Y + 1.5, Z1 - 0.04]} renderOrder={3}>
        <planeGeometry args={[-4.8 - BAY2[0], 3.0]} />
      </mesh>

      {/* the door with its smart lock */}
      <group ref={door} position={[DOOR_X0, Y, Z0 - 0.1]}>
        <mesh material={m.oakInt} position={[0.5, DOOR_H / 2, 0]} castShadow>
          <boxGeometry args={[0.98, DOOR_H - 0.02, 0.05]} />
        </mesh>
        <mesh material={m.darkMetal} position={[0.84, 1.1, -0.04]}>
          <boxGeometry args={[0.085, 0.26, 0.03]} />
        </mesh>
        <mesh material={lockMat} position={[0.84, 1.13, -0.056]} rotation-y={Math.PI}>
          <planeGeometry args={[0.07, 0.14]} />
        </mesh>
        <mesh material={ledMat} position={[0.84, 1.005, -0.056]}>
          <boxGeometry args={[0.05, 0.008, 0.004]} />
        </mesh>
        <mesh material={m.bronze} position={[0.78, 0.98, -0.07]}>
          <boxGeometry args={[0.14, 0.02, 0.02]} />
        </mesh>
      </group>
      <mesh material={plateMat} position={[DOOR_X0 - 0.35, Y + 1.55, Z0 - 0.205]} rotation-y={Math.PI}>
        <planeGeometry args={[0.2, 0.1]} />
      </mesh>
      {/* neighbouring door (Unit 11) */}
      <mesh material={m.oakInt} position={[-0.6, Y + DOOR_H / 2, Z0 - 0.22]}>
        <boxGeometry args={[0.98, DOOR_H, 0.04]} />
      </mesh>
      <mesh material={plate11Mat} position={[-1.45, Y + 1.55, Z0 - 0.205]} rotation-y={Math.PI}>
        <planeGeometry args={[0.2, 0.1]} />
      </mesh>

      {/* guest suitcase */}
      <group ref={suitcase} position={[-6.2, Y, 5.0]}>
        <mesh material={m.ink} position={[0, 0.38, 0]} castShadow>
          <boxGeometry args={[0.44, 0.66, 0.26]} />
        </mesh>
        <mesh material={m.brushed} position={[0, 0.82, 0]}>
          <boxGeometry args={[0.2, 0.22, 0.03]} />
        </mesh>
      </group>
      {/* housekeeping cart */}
      <group ref={cart} position={[DOOR_X0 + 0.5, Y, 5.25]}>
        <mesh material={m.darkMetal} position={[0, 0.55, 0]}>
          <boxGeometry args={[0.9, 0.04, 0.5]} />
        </mesh>
        <mesh material={m.darkMetal} position={[0, 0.12, 0]}>
          <boxGeometry args={[0.9, 0.04, 0.5]} />
        </mesh>
        {[-0.42, 0.42].map((x) => (
          <mesh key={x} material={m.darkMetal} position={[x, 0.55, 0]}>
            <boxGeometry args={[0.03, 1.1, 0.48]} />
          </mesh>
        ))}
        <mesh material={m.linen} position={[-0.18, 0.7, 0]}>
          <boxGeometry args={[0.4, 0.24, 0.4]} />
        </mesh>
        <mesh material={m.white} position={[0.2, 0.68, 0]}>
          <boxGeometry args={[0.34, 0.22, 0.4]} />
        </mesh>
        <mesh material={m.sofa} position={[0, 0.3, 0]}>
          <boxGeometry args={[0.8, 0.34, 0.44]} />
        </mesh>
      </group>
      <pointLight ref={light} position={[-6.6, Y + 2.5, 6.8]} intensity={0} distance={14} decay={2} />
      {/* balcony beyond the window is part of the facade; floor slab under the room belongs to the tower */}
      <group position={[0, 0, B.winZ]} />
    </group>
  )
}
