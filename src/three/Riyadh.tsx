import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector3,
  type WebGLProgramParametersWithUniforms,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { hash } from '../core/math'
import { state } from '../core/store'
import type { Mats } from './materials'
import { palmCrown } from './plants'
import { ARTERIALS } from './District'
import { sky, U } from './timeOfDay'

/**
 * Riyadh on the horizon: Kingdom Centre, Al Faisaliah and the KAFD cluster (with a crystalline
 * PIF-like tower) as believable massings in curtain-wall glass, plus palm-lined boulevards.
 * Positions are art-directed so the landmarks sit in clear sky between the tower and the copy
 * in the hero, beside the tower at night, near the centre of the final shot, and in the rooftop view.
 */

export const KINGDOM = new Vector3(1197, 0, -2152)
export const FAISALIAH = new Vector3(1243, 0, -1774)
export const KAFD = new Vector3(2056, 0, 1355)
/** boulevards: [x0, z0, x1, z1, half width] */
export const BOULEVARDS: [number, number, number, number, number][] = ARTERIALS

interface GlassOpts {
  tint: string
  spandrel: string
  floorH?: number
  colW?: number
  lit?: number
  warm?: number
  rough?: number
  cap?: number
}

/** Curtain-wall glass: floor bands, mullions and night windows computed from world position. */
export function towerGlass(o: GlassOpts) {
  const m = new MeshStandardMaterial({ color: o.tint, metalness: 0.85, roughness: o.rough ?? 0.12, envMapIntensity: 1.25 })
  const spand = new Color(o.spandrel)
  m.onBeforeCompile = (sh: WebGLProgramParametersWithUniforms) => {
    sh.uniforms.uNight = U.uNight
    sh.uniforms.uSpand = { value: spand }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nvarying vec3 vWN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * objectNormal);')
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWP;
        varying vec3 vWN;
        uniform float uNight;
        uniform vec3 uSpand;
        float rh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 an = abs(vWN);
        float uu = an.x > an.z ? vWP.z : vWP.x;
        float fl = vWP.y / ${(o.floorH ?? 4.2).toFixed(2)};
        float fi = floor(fl);
        float fy = fract(fl);
        float cc = uu / ${(o.colW ?? 1.6).toFixed(2)};
        float ci = floor(cc);
        float cx = fract(cc);
        float flt = step(0.8, an.y);
        // AA-ish band masks (the towers are far away: soft edges avoid shimmering)
        float wband = fwidth(fl) * 1.5;
        float spandrel = (1.0 - smoothstep(0.2 - wband, 0.2 + wband, fy)) * (1.0 - flt);
        float wcol = fwidth(cc) * 1.5;
        float mull = (1.0 - smoothstep(0.07 - wcol, 0.07 + wcol, cx)) * (1.0 - flt);
        float panelVar = rh(vec2(ci * 0.37 + fi * 0.11, fi)) * 0.12;
        diffuseColor.rgb = mix(diffuseColor.rgb * (0.94 + panelVar), uSpand, max(spandrel * 0.85, mull * 0.6));
        diffuseColor.rgb = mix(diffuseColor.rgb, uSpand * 0.9, flt);
        float bay = floor(ci / 2.0);
        float h1 = rh(vec2(bay, fi));
        float litW = step(1.0 - ${(o.lit ?? 0.42).toFixed(2)}, h1) * (1.0 - spandrel) * (1.0 - mull) * (1.0 - flt);
        `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor + panelVar * 0.4, 0.55, max(spandrel, flt));`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, 0.2, max(spandrel, flt));`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 wc = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.74, 0.45), step(1.0 - ${(o.warm ?? 0.6).toFixed(2)}, rh(vec2(bay * 3.1, fi * 1.7))));
        totalEmissiveRadiance += wc * litW * uNight * (0.55 + 0.6 * rh(vec2(bay, fi * 2.3)));`,
      )
      .replace(
        '#include <fog_fragment>',
        `#ifdef USE_FOG
          float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
          gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, min(fogFactor, mix(${(o.cap ?? 0.6).toFixed(2)}, 0.3, uNight)) );
        #endif`,
      )
  }
  m.customProgramCacheKey = () => `riyadh-glass-${o.floorH ?? 4.2}-${o.colW ?? 1.6}-${o.lit ?? 0.42}-${o.warm ?? 0.6}-${o.cap ?? 0.6}`
  return m
}

/** stone/concrete for podiums and structure, hazed like the glass */
function hazedStone(color: string, cap = 0.62) {
  const m = new MeshStandardMaterial({ color, roughness: 0.8 })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = U.uNight
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace(
      '#include <fog_fragment>',
      `#ifdef USE_FOG
        float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
        gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, min(fogFactor, mix(${cap.toFixed(2)}, 0.35, uNight)) );
      #endif`,
    )
  }
  m.customProgramCacheKey = () => 'riyadh-stone-' + cap
  return m
}

/** Kingdom Centre: tapering elliptical body; the upper third opens in a parabolic void spanned by the sky bridge */
function kingdomGeometry() {
  const H = 302
  const s = new Shape()
  // outer silhouette: gentle inward curve to the two horns
  s.moveTo(-36, 0)
  s.bezierCurveTo(-35.5, 110, -34, 220, -30.5, H)
  s.lineTo(-24, H - 1)
  // void: from the horn tips down to a rounded bottom at ~2/3 height, and back up
  s.bezierCurveTo(-24, 250, -13, 196, 0, 192)
  s.bezierCurveTo(13, 196, 24, 250, 24, H - 1)
  s.lineTo(30.5, H)
  s.bezierCurveTo(34, 220, 35.5, 110, 36, 0)
  s.lineTo(-36, 0)
  const g = new ExtrudeGeometry(s, { depth: 30, bevelEnabled: true, bevelThickness: 1.6, bevelSize: 1.6, bevelSegments: 2, curveSegments: 24 })
  g.translate(0, 0, -15)
  // the plan is an ellipse: pinch the long faces toward the ends
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const z = p.getZ(i)
    const k = Math.min(1, Math.abs(x) / 38)
    p.setZ(i, z * (1 - 0.55 * k * k))
  }
  g.computeVertexNormals()
  // sky bridge across the top of the void
  const bridge = new BoxGeometry(50, 4.2, 9)
  bridge.translate(0, H - 4.2, 0)
  // the lit edge of the void (night)
  const pts: Vector3[] = []
  for (let i = 0; i <= 40; i++) {
    const t = i / 40
    const a = -1 + 2 * t
    // matches the bezier pair closely enough at this distance
    const x = a * 24
    const y = 192 + Math.pow(Math.abs(a), 1.7) * (H - 1 - 192)
    pts.push(new Vector3(x, y, 0))
  }
  const edge = new TubeGeometry(new CatmullRomCurve3(pts), 60, 0.9, 5, false)
  // podium (shopping centre)
  const podium = new BoxGeometry(150, 24, 90)
  podium.translate(0, 12, 0)
  return { g, bridge, edge, podium }
}

/** Al Faisaliah: four tapering corner legs converging to a spire, glass between, a golden sphere near the top */
function faisaliahGeometry() {
  const H = 267
  const legs: BufferGeometry[] = []
  const base = 27
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2
    const bx = Math.cos(a) * base
    const bz = Math.sin(a) * base
    // a leg from the base corner to the apex, built as a tapered box along its axis
    const from = new Vector3(bx, 0, bz)
    const to = new Vector3(0, H - 6, 0)
    const len = from.distanceTo(to)
    const leg = new CylinderGeometry(1.6, 3.4, len, 4, 1)
    leg.rotateY(Math.PI / 4)
    const mid = from.clone().add(to).multiplyScalar(0.5)
    const dir = to.clone().sub(from).normalize()
    const o = new Object3D()
    o.position.copy(mid)
    o.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir)
    o.updateMatrix()
    leg.applyMatrix4(o.matrix)
    legs.push(leg.toNonIndexed())
  }
  const spire = new CylinderGeometry(0.2, 1.6, 22, 6)
  spire.translate(0, H - 11, 0)
  legs.push(spire.toNonIndexed())
  const frame = mergeGeometries(legs)!
  frame.computeVertexNormals()
  // the glass body: a square frustum (rotated so its faces sit between the legs) up to the sphere
  const body = new CylinderGeometry(9.5, base * 0.98, 196, 4, 8)
  body.rotateY(Math.PI / 4)
  body.translate(0, 98, 0)
  // flat faces read as facets
  const bodyNI = body.toNonIndexed()
  bodyNI.computeVertexNormals()
  const sphere = new SphereGeometry(12, 32, 20)
  sphere.translate(0, 206, 0)
  const podium = new BoxGeometry(110, 14, 110)
  podium.translate(0, 7, 0)
  return { frame, body: bodyNI, sphere, podium }
}

/** crystalline tower (PIF-like): a faceted, slightly twisting prism whose crown is cut by inclined planes */
function crystalGeometry(H: number, r0: number, r1: number, sides: number, twist: number, seed: number) {
  const rings = 10
  const pos: number[] = []
  const ring = (k: number) => {
    const t = k / rings
    const y = t * H
    const r = r0 + (r1 - r0) * Math.pow(t, 1.3)
    const out: Vector3[] = []
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2 + t * twist + (j % 2 ? 0.08 : 0)
      const rr = r * (j % 2 ? 0.86 : 1)
      // crown: alternate vertices fall away in steep facets
      const crown = k === rings ? (hash(j * 3.3 + seed) - 0.3) * H * 0.07 : 0
      out.push(new Vector3(Math.cos(a) * rr, y + crown, Math.sin(a) * rr))
    }
    return out
  }
  const R = Array.from({ length: rings + 1 }, (_, k) => ring(k))
  const tri = (a: Vector3, b: Vector3, c: Vector3) => pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
  for (let k = 0; k < rings; k++)
    for (let j = 0; j < sides; j++) {
      const a = R[k][j]
      const b = R[k][(j + 1) % sides]
      const c = R[k + 1][(j + 1) % sides]
      const d = R[k + 1][j]
      tri(a, c, b)
      tri(a, d, c)
    }
  // crown: a fan to an off-centre apex (inclined planes)
  const top = R[rings]
  const apex = new Vector3(r1 * 0.2, H * 1.06, -r1 * 0.15)
  for (let j = 0; j < sides; j++) tri(top[j], apex, top[(j + 1) % sides])
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

/** a rectangular office tower with chamfered corners and an optional sloped top */
function chamferTower(w: number, d: number, h: number, ch: number, slope: number) {
  const s = new Shape()
  s.moveTo(-w / 2 + ch, -d / 2)
  s.lineTo(w / 2 - ch, -d / 2)
  s.lineTo(w / 2, -d / 2 + ch)
  s.lineTo(w / 2, d / 2 - ch)
  s.lineTo(w / 2 - ch, d / 2)
  s.lineTo(-w / 2 + ch, d / 2)
  s.lineTo(-w / 2, d / 2 - ch)
  s.lineTo(-w / 2, -d / 2 + ch)
  const g = new ExtrudeGeometry(s, { depth: h, bevelEnabled: false })
  g.rotateX(-Math.PI / 2)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) if (p.getY(i) > h - 0.01) p.setY(i, h + (p.getX(i) / w) * slope)
  const out = g.toNonIndexed()
  out.computeVertexNormals()
  return out
}

/** KAFD: the crystalline PIF-like tower and its neighbours */
const KAFD_TOWERS: { x: number; z: number; kind: 'crystal' | 'box'; h: number; w: number; d: number; slope?: number; tint: number }[] = [
  { x: 0, z: 0, kind: 'crystal', h: 385, w: 30, d: 30, tint: 0 },
  { x: -95, z: 70, kind: 'box', h: 262, w: 44, d: 36, slope: 26, tint: 1 },
  { x: 90, z: 40, kind: 'box', h: 236, w: 40, d: 40, slope: -18, tint: 2 },
  { x: -40, z: -120, kind: 'crystal', h: 300, w: 26, d: 26, tint: 1 },
  { x: 150, z: -90, kind: 'box', h: 200, w: 36, d: 30, slope: 0, tint: 0 },
  { x: -170, z: -40, kind: 'box', h: 182, w: 38, d: 32, slope: 14, tint: 2 },
  { x: 60, z: 150, kind: 'box', h: 168, w: 34, d: 34, slope: 0, tint: 1 },
  { x: -120, z: 190, kind: 'box', h: 150, w: 40, d: 30, slope: -10, tint: 0 },
  { x: 210, z: 80, kind: 'box', h: 140, w: 30, d: 30, slope: 0, tint: 2 },
]

export function Riyadh({ m }: { m: Mats }) {
  const mobile = state.mobile
  const mats = useMemo(() => {
    const kingdomGlass = towerGlass({ tint: '#9aa6b0', spandrel: '#5d6670', floorH: 4.3, colW: 1.8, lit: 0.3, warm: 0.35, rough: 0.1, cap: 0.5 })
    const faisGlass = towerGlass({ tint: '#a8a294', spandrel: '#6b6658', floorH: 4.0, colW: 2.2, lit: 0.35, warm: 0.7, rough: 0.14, cap: 0.5 })
    const glassA = towerGlass({ tint: '#8fa3b4', spandrel: '#56636e', floorH: 4.2, colW: 1.5, lit: 0.48, warm: 0.45, rough: 0.09, cap: 0.6 })
    const glassB = towerGlass({ tint: '#b4b2aa', spandrel: '#77736a', floorH: 4.0, colW: 1.4, lit: 0.42, warm: 0.65, rough: 0.12, cap: 0.6 })
    const glassC = towerGlass({ tint: '#8c8a86', spandrel: '#4c4a46', floorH: 4.4, colW: 1.7, lit: 0.38, warm: 0.55, rough: 0.1, cap: 0.6 })
    const frame = hazedStone('#d9d2c4')
    const podium = hazedStone('#cdbd9f')
    const gold = new MeshStandardMaterial({ color: '#d6a24c', metalness: 1, roughness: 0.2, emissive: new Color('#ffb24a'), emissiveIntensity: 0 })
    const arch = new MeshBasicMaterial({ color: new Color('#cfe0ff'), toneMapped: false, transparent: true, opacity: 0, fog: false })
    const bridgeLit = new MeshBasicMaterial({ color: new Color('#fff1da'), toneMapped: false, transparent: true, opacity: 0, fog: false })
    const road = new MeshStandardMaterial({ color: '#4a4540', roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
    return { kingdomGlass, faisGlass, glass: [glassA, glassB, glassC], frame, podium, gold, arch, bridgeLit, road }
  }, [])
  const kc = useMemo(kingdomGeometry, [])
  const fs = useMemo(faisaliahGeometry, [])
  const kafd = useMemo(
    () =>
      KAFD_TOWERS.map((t, i) => ({
        ...t,
        geo: t.kind === 'crystal' ? crystalGeometry(t.h, t.w * (i === 0 ? 1.0 : 0.9), t.w * 0.45, 8, i === 0 ? 0.35 : -0.25, i) : chamferTower(t.w, t.d, t.h, 5, t.slope ?? 0),
      })),
    [],
  )

  // palm-lined boulevards
  const palms = useMemo(() => {
    // distant palms: a light trunk and a sparse crown (they are a few pixels tall)
    const trunk = new CylinderGeometry(0.2, 0.32, 10, 6, 1, true)
    trunk.translate(0, 5, 0)
    const t = { geo: trunk, top: new Vector3(0, 10.1, 0) }
    const crown = palmCrown(t.top, 6, 3)
    const items: [number, number, number][] = []
    BOULEVARDS.forEach(([x0, z0, x1, z1, hw], bi) => {
      const len = Math.hypot(x1 - x0, z1 - z0)
      const ux = (x1 - x0) / len
      const uz = (z1 - z0) / len
      const step = state.soft ? 90 : mobile ? 44 : 32
      for (let d = 0; d < len; d += step) {
        const cx = x0 + ux * d
        const cz = z0 + uz * d
        if (Math.hypot(cx, cz) < 190) continue
        // sidewalk rows and the median row, as on Riyadh's arterials
        for (const off of [-hw + 2, 0, hw - 2]) {
          items.push([cx - uz * off, cz + ux * off, hash(d * 0.37 + bi + off) * 6.28])
        }
      }
    })
    return { trunk: t.geo, crown, items }
  }, [mobile])
  const trunks = useRef<InstancedMesh>(null)
  const crowns = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const o = new Object3D()
    palms.items.forEach(([x, z, r], i) => {
      o.position.set(x, 0, z)
      o.rotation.set(0, r, 0)
      const s = 0.85 + hash(i * 1.7) * 0.35
      o.scale.set(s, s, s)
      o.updateMatrix()
      trunks.current!.setMatrixAt(i, o.matrix)
      crowns.current!.setMatrixAt(i, o.matrix)
    })
    trunks.current!.instanceMatrix.needsUpdate = true
    crowns.current!.instanceMatrix.needsUpdate = true
    trunks.current!.computeBoundingSphere()
    crowns.current!.computeBoundingSphere()
  }, [palms])

  useFrame(() => {
    const n = sky.night
    mats.gold.emissiveIntensity = 0.15 + n * 2.2
    mats.arch.opacity = n
    mats.bridgeLit.opacity = n * 0.9
  })

  const root = useRef<Group>(null)
  useLayoutEffect(() => {
    // the far city is drawn by the main camera and skipped by the water mirror (layer 1)
    root.current?.traverse((o) => o.layers.set(1))
  }, [])
  return (
    <group ref={root}>
      {/* Kingdom Centre: the long face turned toward the property so the opening reads */}
      <group position={KINGDOM} rotation-y={-0.5}>
        <mesh geometry={kc.g} material={mats.kingdomGlass} />
        <mesh geometry={kc.bridge} material={mats.frame} />
        <mesh geometry={kc.podium} material={mats.podium} />
        <mesh geometry={kc.edge} material={mats.arch} position-z={15.5} />
        <mesh geometry={kc.edge} material={mats.arch} position-z={-15.5} />
        <mesh material={mats.bridgeLit} position={[0, 297.8, 4.7]}>
          <boxGeometry args={[48, 1.2, 0.3]} />
        </mesh>
      </group>
      {/* Al Faisaliah */}
      <group position={FAISALIAH} rotation-y={0.32}>
        <mesh geometry={fs.body} material={mats.faisGlass} />
        <mesh geometry={fs.frame} material={mats.frame} />
        <mesh geometry={fs.sphere} material={mats.gold} />
        <mesh geometry={fs.podium} material={mats.podium} />
      </group>
      {/* KAFD */}
      <group position={KAFD} rotation-y={-0.4}>
        {kafd.map((t, i) => (
          <mesh key={i} geometry={t.geo} material={mats.glass[t.tint]} position={[t.x, 0, t.z]} rotation-y={hash(i * 2.9) * 1.2} />
        ))}
      </group>
      <instancedMesh ref={trunks} args={[palms.trunk, m.trunk, palms.items.length]} />
      <instancedMesh ref={crowns} args={[palms.crown, m.frond, palms.items.length]} />
    </group>
  )
}
