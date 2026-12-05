import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  BoxGeometry,
  Group,
  Color,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  type WebGLProgramParametersWithUniforms,
} from 'three'
import { hash } from '../core/math'
import { state } from '../core/store'
import { District } from './District'
import type { Mats } from './materials'
import type { Textures } from './textures'
import { sky } from './timeOfDay'

/** City blocks use world-scaled UVs computed in the shader from the instance scale */
function makeCityMaterial(t: Textures) {
  const m = new MeshStandardMaterial({
    map: t.cityColor,
    emissiveMap: t.cityEmissive,
    emissive: new Color('#ffd9a8'),
    emissiveIntensity: 0,
    roughness: 0.85,
    color: '#ffffff',
  })
  m.onBeforeCompile = (sh: WebGLProgramParametersWithUniforms) => {
    sh.vertexShader = sh.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      #ifdef USE_INSTANCING
      {
        vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vec3 an = abs(normal);
        vec2 rep = an.x > 0.5 ? vec2(sc.z, sc.y) : (an.y > 0.5 ? vec2(0.0) : vec2(sc.x, sc.y));
        vec2 off = vec2(instanceMatrix[3].x * 0.013, instanceMatrix[3].z * 0.017);
        #ifdef USE_MAP
          vMapUv = uv * rep / vec2(24.0, 48.0) + off;
        #endif
        #ifdef USE_EMISSIVEMAP
          vEmissiveMapUv = uv * rep / vec2(24.0, 48.0) + off;
        #endif
      }
      #endif`,
    )
  }
  capFog(m, 0.7)
  m.customProgramCacheKey = () => 'city-v2'
  return m
}

/** distant city: aerial perspective that never fully swallows the skyline */
function capFog(m: MeshStandardMaterial, cap: number) {
  const prev = m.onBeforeCompile
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r)
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <fog_fragment>',
      `#ifdef USE_FOG
        #ifdef FOG_EXP2
          float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
        #else
          float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
        #endif
        gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, min(fogFactor, ${cap.toFixed(2)}) );
      #endif`,
    )
  }
}

/** Riyadh's low-rise palette: sand, cream, limestone and the odd grey-beige render */
const PALETTE = ['#dccbb0', '#d1bd9e', '#e5d8c2', '#c5b192', '#d8cab7', '#cbbca7', '#e0cfb4', '#bfae97'].map((c) => new Color(c))
const TOWER_GLASS = new Color('#9aa3a8')
const tone = (i: number) => PALETTE[Math.floor(hash(i * 3.31 + 0.7) * PALETTE.length)].clone().multiplyScalar(0.94 + hash(i * 7.7) * 0.1)

/** Olaya / King Fahd Road: a band of mid-high towers between and beyond the two landmarks */
export function tallTowers(mobile: boolean) {
  const tall: { x: number; z: number; w: number; d: number; h: number }[] = []
  for (let k = 0; k < (mobile ? 18 : 34); k++) {
    const u = hash(k * 7.1)
    const cx = 1150 + (u - 0.5) * 900 + (hash(k * 1.3) - 0.5) * 260
    const cz = -1950 + (u - 0.5) * -1100 + (hash(k * 3.9) - 0.5) * 260
    if (Math.hypot(cx - 1197, cz + 2152) < 110 || Math.hypot(cx - 1243, cz + 1774) < 100) continue
    tall.push({ x: cx, z: cz, w: 22 + hash(k * 2.2) * 22, d: 22 + hash(k * 6.6) * 20, h: 45 + Math.pow(hash(k * 8.8), 1.6) * 110 })
  }
  return tall
}

/** The downtown towers on the horizon (the district around the property is in District.tsx) */
export function City({ m, tex }: { m: Mats; tex: Textures }) {
  const mobile = state.mobile
  const mat = useMemo(() => makeCityMaterial(tex), [tex])
  const towers = useRef<InstancedMesh>(null)
  const tall = useMemo(() => tallTowers(mobile || state.soft), [mobile])
  useLayoutEffect(() => {
    const o = new Object3D()
    tall.forEach((b, i) => {
      o.position.set(b.x, b.h / 2, b.z)
      o.scale.set(b.w, b.h, b.d)
      o.updateMatrix()
      towers.current!.setMatrixAt(i, o.matrix)
      towers.current!.setColorAt(i, tone(i + 500).lerp(TOWER_GLASS, 0.35 + hash(i * 1.9) * 0.4))
    })
    towers.current!.instanceMatrix.needsUpdate = true
    if (towers.current!.instanceColor) towers.current!.instanceColor.needsUpdate = true
    towers.current!.computeBoundingSphere()
  }, [tall])
  const box = useMemo(() => new BoxGeometry(1, 1, 1), [])
  useFrame(() => {
    mat.emissiveIntensity = sky.night * 0.75
  })
  const root = useRef<Group>(null)
  useLayoutEffect(() => {
    root.current?.traverse((o) => o.layers.set(1))
  }, [])
  const avoid = useMemo(() => tall.map((b) => ({ x: b.x, z: b.z, r: Math.max(b.w, b.d) * 0.5 + 60 })), [tall])
  return (
    <group ref={root}>
      <instancedMesh ref={towers} args={[box, mat, tall.length]} />
      {!/[?&]nodistrict/.test(location.search) && <District avoid={avoid} trunk={m.trunk} frond={m.frond} />}
    </group>
  )
}
