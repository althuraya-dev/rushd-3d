import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  Euler,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three'
import { hash } from '../core/math'
import { state } from '../core/store'
import { glowTexture } from './canvasTex'
import { GeoBuilder } from './geom'
import { B, HERO_POOL, PLAZA_POOL } from './layout'
import { SITE } from './District'
import type { Mats } from './materials'
import { boulder, grassTuft, leafCluster, oliveTree, palmCrown, palmTrunk } from './plants'
import type { Textures } from './textures'
import { sky } from './timeOfDay'
import { makeWaterMaterial, registerWater, unregisterWater, WATER_Y, WaterReflector } from './Water'

type Inst = { p: [number, number, number]; s: number; r: number }

function Instances({ geo, mat, items, shadow = false }: { geo: BufferGeometry; mat: Material; items: Inst[]; shadow?: boolean }) {
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = new Matrix4()
    const q = new Quaternion()
    items.forEach((it, i) => {
      q.setFromEuler(new Euler(0, it.r, 0))
      m.compose(new Vector3(...it.p), q, new Vector3(it.s, it.s, it.s))
      ref.current!.setMatrixAt(i, m)
    })
    ref.current!.instanceMatrix.needsUpdate = true
    ref.current!.computeBoundingSphere()
  }, [items])
  return <instancedMesh ref={ref} args={[geo, mat, items.length]} castShadow={shadow} receiveShadow />
}

/** scatter points inside rectangles, avoiding the pool & building */
function scatter(n: number, rects: [number, number, number, number][], seed: number, sMin: number, sMax: number, y = 0): Inst[] {
  const out: Inst[] = []
  let i = 0
  while (out.length < n && i < n * 6) {
    i++
    const r = rects[Math.floor(hash(seed + i * 0.77) * rects.length)]
    const x = r[0] + hash(seed + i * 1.13) * (r[2] - r[0])
    const z = r[1] + hash(seed + i * 2.71) * (r[3] - r[1])
    out.push({ p: [x, y, z], s: sMin + hash(seed + i * 3.3) * (sMax - sMin), r: hash(seed + i * 5.9) * Math.PI * 2 })
  }
  return out
}

// planting beds [x0, z0, x1, z1]
const TALL_BEDS: [number, number, number, number][] = [
  [-38, 17, -15, 46],
  [15, 17, 38, 46],
  [-14.2, 11, -5.5, 15.5],
  [5.5, 11, 14.2, 15.5],
  [-46, -20, -17, 8],
  [17, -20, 46, 8],
  // the hero garden: a grove on the left of the pool
  [-100, 54, -38, 120],
]
/** low planting only (keeps the right of the hero frame open for the copy) */
const LOW_BEDS: [number, number, number, number][] = [
  [8, 54, 70, 112],
  [-34, 54, -8, 64.4],
  [-38, 107.6, 8, 116],
]
const BEDS = [...TALL_BEDS, ...LOW_BEDS]

const PALMS: [number, number, number, number][] = [
  // x, z, height, lean
  [-19, 21, 8.5, 0.3],
  [-24, 33, 10, -0.4],
  [-30, 24, 7.5, 0.5],
  [-20, 42, 9, 0.2],
  [19, 22, 9, -0.3],
  [21, 43, 8, 0.35],
  [-34, 52, 11, 0.3],
  [-12, 50, 8, -0.35],
  [12, 50, 9.5, 0.25],
  [-40, 0, 9, 0.2],
  [40, -6, 10, -0.3],
  [-28, -14, 8, 0.3],
  [30, -14, 8.5, -0.2],
  // hero framing: a grove on the left of the pool, two palms beside the tower's foot
  [-40, 86, 11, 0.35],
  [-47, 95, 9.5, -0.25],
  [-38, 72, 10, 0.2],
  [-52, 79, 11, 0.4],
  [-62, 92, 9, 0.25],
  [-45, 62, 9.5, -0.3],
  [4, 60, 10, 0.3],
]

export function Landscape({ m, tex }: { m: Mats; tex: Textures }) {
  // (the lite software-rendered mode uses the phones' planting densities)
  const mobile = state.mobile || state.soft

  // ------------------------------------------------ hardscape
  const hard = useMemo(() => {
    const P = PLAZA_POOL
    const H = HERO_POOL
    const pave = new GeoBuilder(2.4)
    // plaza with a hole for the forecourt pool
    pave.span(-48, -0.12, -30, 48, 0, P.z0)
    pave.span(-48, -0.12, P.z1, 48, 0, 52)
    pave.span(-48, -0.12, P.z0, P.x0, 0, P.z1)
    pave.span(P.x1, -0.12, P.z0, 48, 0, P.z1)
    // hero pool deck: a broad travertine terrace with the basin cut out
    const D = 3.4
    pave.span(H.x0 - D, -0.12, H.z0 - D, H.x1 + D, 0.02, H.z0)
    pave.span(H.x0 - D, -0.12, H.z1, H.x1 + D, 0.02, H.z1 + D)
    pave.span(H.x0 - D, -0.12, H.z0, H.x0, 0.02, H.z1)
    pave.span(H.x1, -0.12, H.z0, H.x1 + D, 0.02, H.z1)
    // a walk from the plaza down to the deck
    pave.span(-6, -0.12, 52, 2, 0.0, H.z0 - D)
    const stone = new GeoBuilder(1.2)
    // copings: thin, crisp stone lips that catch the low sun
    const coping = (x0: number, z0: number, x1: number, z1: number, w: number, h: number) => {
      stone.span(x0 - w, -0.05, z0 - w, x1 + w, h, z0)
      stone.span(x0 - w, -0.05, z1, x1 + w, h, z1 + w)
      stone.span(x0 - w, -0.05, z0, x0, h, z1)
      stone.span(x1, -0.05, z0, x1 + w, h, z1)
    }
    coping(P.x0 + 0.4, P.z0 + 0.4, P.x1 - 0.4, P.z1 - 0.4, 0.4, 0.12)
    coping(H.x0, H.z0, H.x1, H.z1, 0.55, 0.16)
    // bed curbs
    for (const [x0, z0, x1, z1] of BEDS) {
      stone.span(x0, 0, z0, x1, 0.22, z0 + 0.25)
      stone.span(x0, 0, z1 - 0.25, x1, 0.22, z1)
      stone.span(x0, 0, z0, x0 + 0.25, 0.22, z1)
      stone.span(x1 - 0.25, 0, z0, x1, 0.22, z1)
    }
    // sign monolith
    stone.span(-15.6, 0, 37.4, -12.6, 3.0, 38.2)
    // benches along the pools
    for (const x of [-6, 6]) stone.span(x - 1.4, 0, 38.2, x + 1.4, 0.45, 38.8)
    for (const z of [78, 92]) stone.span(H.x0 - 2.9, 0, z - 1.5, H.x0 - 2.2, 0.45, z + 1.5)
    // basin floors (dark stone, read through the water up close)
    const basin = new GeoBuilder(3)
    basin.span(P.x0, -0.7, P.z0, P.x1, -0.6, P.z1)
    basin.span(H.x0, -0.7, H.z0, H.x1, -0.6, H.z1)
    const gravel = new GeoBuilder(6)
    for (const [x0, z0, x1, z1] of BEDS) gravel.span(x0 + 0.25, 0, z0 + 0.25, x1 - 0.25, 0.14, z1 - 0.25)
    // the property's grounds: decomposed-granite gravel over the whole superblock (no bare desert
    // between the gardens), with the two pools cut out
    const grounds = new GeoBuilder(6)
    const holes = [
      { x0: P.x0, x1: P.x1, z0: P.z0, z1: P.z1 },
      { x0: H.x0, x1: H.x1, z0: H.z0, z1: H.z1 },
    ]
    const cut = (r: { x0: number; x1: number; z0: number; z1: number }, hs: typeof holes): (typeof r)[] => {
      if (!hs.length) return [r]
      const [h, ...rest] = hs
      if (h.x0 >= r.x1 || h.x1 <= r.x0 || h.z0 >= r.z1 || h.z1 <= r.z0) return cut(r, rest)
      const out: (typeof r)[] = []
      if (h.z0 > r.z0) out.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: h.z0 })
      if (h.z1 < r.z1) out.push({ x0: r.x0, x1: r.x1, z0: h.z1, z1: r.z1 })
      const z0 = Math.max(r.z0, h.z0)
      const z1 = Math.min(r.z1, h.z1)
      if (h.x0 > r.x0) out.push({ x0: r.x0, x1: h.x0, z0, z1 })
      if (h.x1 < r.x1) out.push({ x0: h.x1, x1: r.x1, z0, z1 })
      return out.flatMap((o) => cut(o, rest))
    }
    for (const r of cut({ x0: SITE.x0, x1: SITE.x1, z0: SITE.z0, z1: SITE.z1 }, holes)) grounds.span(r.x0, -0.12, r.z0, r.x1, -0.03, r.z1)
    return { pave: pave.build(), stone: stone.build(), basin: basin.build(), gravel: gravel.build(), grounds: grounds.build() }
  }, [])

  // ------------------------------------------------ vegetation
  const palms = useMemo(() => {
    const list = mobile ? PALMS.filter((_, i) => i % 2 === 0) : PALMS
    // three trunk variants
    const variants = [8, 9.5, 11].map((h) => {
      const t = palmTrunk(h, 0.35)
      return { trunk: t.geo, crown: palmCrown(t.top, state.soft ? 18 : mobile ? 24 : 42, state.soft ? 6 : mobile ? 8 : 12), h }
    })
    const groups = variants.map(() => [] as Inst[])
    list.forEach(([x, z, h, lean], i) => {
      const vi = h < 8.8 ? 0 : h < 10.2 ? 1 : 2
      groups[vi].push({ p: [x, 0.12, z], s: 0.9 + hash(i) * 0.2, r: (lean > 0 ? 0 : Math.PI) + hash(i * 3) * 1.2 })
    })
    return { variants, groups }
  }, [mobile])

  const shrubs = useMemo(() => {
    const geo = leafCluster(mobile ? 5 : 8, 1.4, 3)
    const k = mobile ? 0.35 : 1
    return {
      geo,
      items: [
        ...scatter(Math.round(380 * k), TALL_BEDS, 17, 0.55, 1.45, 0.12),
        ...scatter(Math.round(120 * k), LOW_BEDS, 23, 0.4, 0.85, 0.12),
        // the hero garden is planted densely: it is the foreground of the opening shot
        ...scatter(Math.round(320 * k), [LOW_BEDS[0]], 29, 0.35, 0.9, 0.12),
        ...scatter(Math.round(140 * k), [TALL_BEDS[6]], 31, 0.6, 1.5, 0.12),
      ],
    }
  }, [mobile])
  const grass = useMemo(() => {
    const k = mobile ? 0.3 : 1
    return {
      geo: grassTuft(1.0),
      items: [
        ...scatter(Math.round(520 * k), BEDS, 41, 0.6, 1.3, 0.12),
        ...scatter(Math.round(560 * k), [LOW_BEDS[0]], 43, 0.5, 1.2, 0.12),
        ...scatter(Math.round(220 * k), [TALL_BEDS[6]], 47, 0.6, 1.3, 0.12),
        ...scatter(Math.round(90 * k), [LOW_BEDS[1], LOW_BEDS[2]], 53, 0.5, 1.0, 0.12),
      ],
    }
  }, [mobile])
  const rocks = useMemo(() => ({ geo: boulder(5), items: scatter(mobile ? 18 : 64, BEDS, 77, 0.35, 1.0, 0.1) }), [mobile])
  const olives = useMemo(() => {
    const t = oliveTree()
    const items: Inst[] = [
      { p: [-9.5, 0.12, 13.2], s: 1.1, r: 0.3 },
      { p: [9.5, 0.12, 13.2], s: 1.0, r: 1.3 },
      { p: [-31, 0.12, 40], s: 1.3, r: 2 },
      { p: [30, 0.12, 40], s: 1.2, r: 0.7 },
      { p: [-26, 0.12, 56], s: 1.3, r: 1.1 },
      { p: [24, 0.12, 55], s: 1.2, r: 2.4 },
      { p: [-60, 0.12, 100], s: 1.5, r: 0.9 },
      { p: [12, 0.12, 62], s: 1.3, r: 2.1 },
      { p: [-58, 0.12, 66], s: 1.5, r: 0.2 },
      { p: [24, 0.12, 80], s: 1.1, r: 1.7 },
    ]
    return { ...t, items }
  }, [])

  // ------------------------------------------------ night lighting: bollards & light pools
  const lights = useMemo(() => {
    const pts: [number, number, number][] = []
    for (let x = -10; x <= 10.01; x += 4) {
      pts.push([x, 0, 20.8])
      pts.push([x, 0, 37.2])
    }
    for (let z = 40; z <= 50; z += 5) {
      pts.push([-3.2, 0, z])
      pts.push([3.2, 0, z])
    }
    const H = HERO_POOL
    for (let x = H.x0 + 2; x <= H.x1 - 1.9; x += 5) {
      pts.push([x, 0, H.z0 - 1.7])
      pts.push([x, 0, H.z1 + 1.7])
    }
    PALMS.forEach(([x, z]) => pts.push([x + 0.9, 0, z + 0.6]))
    return pts
  }, [])
  const bollardGeo = useMemo(() => new CylinderGeometry(0.07, 0.08, 0.75, 8).translate(0, 0.375, 0), [])
  const capGeo = useMemo(() => new CylinderGeometry(0.075, 0.075, 0.12, 8).translate(0, 0.68, 0), [])
  const poolGeo = useMemo(() => new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), [])
  const capMat = useMemo(() => new MeshBasicMaterial({ color: new Color('#ffd2a0'), toneMapped: false }), [])
  const poolMat = useMemo(
    () => new MeshBasicMaterial({ map: glowTexture(), color: new Color('#ffb36b'), transparent: true, blending: AdditiveBlending, depthWrite: false, opacity: 0 }),
    [],
  )
  const bollards: Inst[] = useMemo(() => lights.filter((_, i) => i < 36).map((p) => ({ p, s: 1, r: 0 })), [lights])
  const caps: Inst[] = bollards
  const pools: Inst[] = useMemo(() => lights.map((p) => ({ p: [p[0], 0.05, p[2]], s: 3.2, r: 0 })), [lights])

  useFrame(() => {
    const n = sky.night
    capMat.color.setRGB(1, 0.8, 0.6).multiplyScalar(0.4 + n * 4)
    poolMat.opacity = n * 0.55
  })

  // fine gravel ground: the sand texture, lighter and warmer, with a low normal (no glints)
  const grounds = useMemo(() => new MeshStandardMaterial({ map: m.paving.map, normalMap: m.paving.normalMap, normalScale: m.paving.normalScale, roughness: 0.95, color: '#ded2be', envMapIntensity: 0.5 }), [m])
  const logoGeo = useMemo(() => new PlaneGeometry(2.4, 2.4 / 2.55), [])
  const water = useMemo(() => makeWaterMaterial(tex.waterNormal), [tex])
  const heroWater = useRef<Mesh>(null)
  const plazaWater = useRef<Mesh>(null)
  useEffect(() => {
    const a = heroWater.current
    const b = plazaWater.current
    registerWater(a)
    registerWater(b)
    return () => {
      unregisterWater(a)
      unregisterWater(b)
    }
  }, [])

  return (
    <group>
      {/* desert ground */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.05, 0]} receiveShadow material={m.sand}>
        <planeGeometry args={[7000, 7000]} />
      </mesh>
      <mesh geometry={hard.pave} material={m.paving} receiveShadow />
      <mesh geometry={hard.stone} material={m.stone} castShadow receiveShadow />
      <mesh geometry={hard.gravel} material={m.gravel} receiveShadow />
      <mesh geometry={hard.grounds} material={grounds} receiveShadow />

      {/* still water: the hero pool and the forecourt pool share one planar reflection */}
      <mesh geometry={hard.basin} material={m.ink} />
      <mesh ref={heroWater} rotation-x={-Math.PI / 2} position={[(HERO_POOL.x0 + HERO_POOL.x1) / 2, WATER_Y, (HERO_POOL.z0 + HERO_POOL.z1) / 2]} material={water}>
        <planeGeometry args={[HERO_POOL.x1 - HERO_POOL.x0, HERO_POOL.z1 - HERO_POOL.z0]} />
      </mesh>
      <mesh ref={plazaWater} rotation-x={-Math.PI / 2} position={[0, WATER_Y, (PLAZA_POOL.z0 + PLAZA_POOL.z1) / 2]} material={water}>
        <planeGeometry args={[PLAZA_POOL.x1 - PLAZA_POOL.x0, PLAZA_POOL.z1 - PLAZA_POOL.z0]} />
      </mesh>
      <WaterReflector material={water} />

      {/* sign monolith with the Rushd mark */}
      <mesh geometry={logoGeo} material={m.logoBrass} position={[-14.1, 1.75, 38.22]} />

      {/* palms */}
      {palms.variants.map((v, i) =>
        palms.groups[i].length ? (
          <group key={i}>
            <Instances geo={v.trunk} mat={m.trunk} items={palms.groups[i]} shadow />
            <Instances geo={v.crown} mat={m.frond} items={palms.groups[i]} shadow />
          </group>
        ) : null,
      )}
      <Instances geo={shrubs.geo} mat={m.leaves} items={shrubs.items} shadow={!mobile} />
      <Instances geo={grass.geo} mat={m.grass} items={grass.items} />
      <Instances geo={rocks.geo} mat={m.rock} items={rocks.items} shadow={!mobile} />
      <Instances geo={olives.trunk} mat={m.trunk} items={olives.items} shadow />
      <Instances geo={olives.canopy} mat={m.olive} items={olives.items} shadow />

      {/* bollards + light pools */}
      <Instances geo={bollardGeo} mat={m.darkMetal} items={bollards} />
      <Instances geo={capGeo} mat={capMat} items={caps} />
      <Instances geo={poolGeo} mat={poolMat} items={pools} />
      {/* lobby light spilling onto the plaza */}
      <LobbySpill />
    </group>
  )
}

function LobbySpill() {
  const mat = useMemo(
    () => new MeshBasicMaterial({ map: glowTexture(), color: new Color('#ffbf80'), transparent: true, blending: AdditiveBlending, depthWrite: false, opacity: 0.2 }),
    [],
  )
  useFrame(() => {
    mat.opacity = 0.08 + sky.night * 0.4
  })
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, B.winZ + 3]} material={mat}>
      <planeGeometry args={[34, 9]} />
    </mesh>
  )
}
