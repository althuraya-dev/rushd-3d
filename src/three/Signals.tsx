import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  CatmullRomCurve3,
  Color,
  Mesh,
  MeshBasicMaterial,
  QuadraticBezierCurve3,
  ShaderMaterial,
  TubeGeometry,
  Vector3,
  type Curve,
} from 'three'
import { state } from '../core/store'
import { CH } from '../core/chapters'
import { smoothstep, window4 } from '../core/math'
import { B, CHANNEL_ORIGINS, CHANNEL_OUT, CROWN, NAMED, PROPERTIES, UNIT12 } from './layout'
import { R8FX, U } from './timeOfDay'
import { channelsIn, channelsOut, heroSignal } from './story'

const V = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const F = /* glsl */ `
uniform float uTime; uniform float uProgress; uniform float uAlpha; uniform float uDir; uniform float uBase; uniform float uPulse;
uniform float uDensity; uniform float uSpeed; uniform vec3 uColor; uniform float uHead;
varying vec2 vUv;
void main(){
  float x = vUv.x;
  float reveal = 1.0 - smoothstep(uProgress - 0.015, uProgress, x);
  float flow = fract(x * uDensity - uTime * uSpeed * uDir);
  float dash = smoothstep(0.0, 0.04, flow) * (1.0 - smoothstep(0.04, 0.3, flow));
  float head = exp(-abs(x - uProgress) * 80.0) * uHead * step(uProgress, 0.995);
  float a = (uBase + dash * uPulse) * reveal + head * 3.0;
  gl_FragColor = vec4(uColor * a * uAlpha, 1.0);
  #include <colorspace_fragment>
}`

export function makeStreamMaterial(color = '#F8741B') {
  return new ShaderMaterial({
    vertexShader: V,
    fragmentShader: F,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    toneMapped: false,
    uniforms: {
      uTime: U.uTime,
      uProgress: { value: 1 },
      uAlpha: { value: 1 },
      uDir: { value: 1 },
      uBase: { value: 0.5 },
      uPulse: { value: 2.5 },
      uDensity: { value: 6 },
      uSpeed: { value: 0.6 },
      uHead: { value: 1 },
      uColor: { value: new Color(color) },
    },
  })
}

function tube(curve: Curve<Vector3>, r: number, seg = 120) {
  return new TubeGeometry(curve, seg, r, 6, false)
}

// ------------------------------------------------------------------ hero signal
export function HeroSignal() {
  const mat = useMemo(() => makeStreamMaterial(), [])
  const geo = useMemo(() => {
    const end = NAMED.unit12.pos.clone().setZ(B.balconyZ + 0.15)
    const c = new CatmullRomCurve3([new Vector3(46, 118, -30), new Vector3(30, 78, 4), new Vector3(10, 42, 12), end])
    return tube(c, 0.07, 160)
  }, [])
  const dotRef = useRef<Mesh>(null)
  const frameRef = useRef<Mesh[]>([])
  const frameMat = useMemo(() => new MeshBasicMaterial({ color: new Color('#F8741B'), toneMapped: false, transparent: true }), [])
  const frame = useMemo(() => {
    const [x0, x1] = [-6.433, -3.2]
    const y0 = UNIT12.y0 - 0.5
    const y1 = UNIT12.y0 + 3.0
    const z = B.balconyZ + 0.06
    const w = 0.07
    return [
      { p: [(x0 + x1) / 2, y0, z], s: [x1 - x0 + w, w, w] },
      { p: [(x0 + x1) / 2, y1, z], s: [x1 - x0 + w, w, w] },
      { p: [x0, (y0 + y1) / 2, z], s: [w, y1 - y0, w] },
      { p: [x1, (y0 + y1) / 2, z], s: [w, y1 - y0, w] },
    ]
  }, [])

  useFrame(() => {
    const sig = heroSignal(state.s, state.heroClock)
    mat.uniforms.uProgress.value = sig.draw
    mat.uniforms.uAlpha.value = sig.alpha * (0.8 + 0.2 * Math.sin(state.time * 3))
    mat.uniforms.uBase.value = 0.55
    mat.uniforms.uPulse.value = 2.2
    mat.uniforms.uDensity.value = 5
    if (dotRef.current) {
      dotRef.current.visible = sig.highlight > 0.01
      dotRef.current.scale.setScalar(0.6 + 0.4 * sig.highlight + Math.sin(state.time * 5) * 0.08)
    }
    frameMat.opacity = sig.highlight * 0.95
    frameMat.color.setRGB(1, 0.45, 0.1).multiplyScalar(1.6 + 1.2 * sig.highlight)
    frameRef.current.forEach((m) => m && (m.visible = sig.highlight > 0.01))
  })

  return (
    <group>
      <mesh geometry={geo} material={mat} frustumCulled={false} />
      <mesh ref={dotRef} position={NAMED.unit12.pos.clone().setZ(B.balconyZ + 0.15)} material={frameMat}>
        <sphereGeometry args={[0.16, 16, 12]} />
      </mesh>
      {frame.map((f, i) => (
        <mesh
          key={i}
          ref={(el) => {
            if (el) frameRef.current[i] = el
          }}
          position={f.p as [number, number, number]}
          material={frameMat}
        >
          <boxGeometry args={f.s as [number, number, number]} />
        </mesh>
      ))}
    </group>
  )
}

// ------------------------------------------------------------------ channel streams (lobby)
const CORE_IN = new Vector3(1.95, 3.6, 1.2)
export function ChannelStreams() {
  const ins = useMemo(
    () =>
      CHANNEL_ORIGINS.map((c, i) => {
        const mid = c.entry.clone().lerp(CORE_IN, 0.5).add(new Vector3(0, 0.8 + (i % 2) * 0.5, 0))
        const curve = new CatmullRomCurve3([c.far, c.entry.clone().add(new Vector3(0, 1.5, 6)), c.entry, mid, CORE_IN.clone().add(new Vector3(0, (i - 3) * 0.26, 0))])
        const mat = makeStreamMaterial()
        mat.uniforms.uDensity.value = 18
        mat.uniforms.uSpeed.value = 0.35
        return { geo: tube(curve, 0.035, 200), mat }
      }),
    [],
  )
  const outs = useMemo(
    () =>
      CHANNEL_OUT.map((c, i) => {
        const start = CORE_IN.clone().add(new Vector3(0, -1.2 + i * 0.3, 0.6))
        const curve = new CatmullRomCurve3([start, start.clone().lerp(c.exit, 0.5).add(new Vector3(0, -0.6, 0)), c.exit, c.exit.clone().add(new Vector3(0, 0.5, 6)), c.far])
        const mat = makeStreamMaterial('#ffd2a8')
        mat.uniforms.uDensity.value = 18
        mat.uniforms.uSpeed.value = 0.35
        return { geo: tube(curve, 0.028, 200), mat }
      }),
    [],
  )
  const group = useRef<Mesh>(null)
  useFrame(() => {
    const a = channelsIn(state.s)
    const b = channelsOut(state.s)
    const l = state.s - CH.channels
    ins.forEach(({ mat }, i) => {
      mat.uniforms.uProgress.value = smoothstep(0.12 + i * 0.03, 0.34 + i * 0.03, l)
      mat.uniforms.uAlpha.value = a
      mat.uniforms.uBase.value = 0.35
      mat.uniforms.uPulse.value = 3
    })
    outs.forEach(({ mat }, i) => {
      mat.uniforms.uProgress.value = smoothstep(0.62 + i * 0.03, 0.82 + i * 0.03, l)
      mat.uniforms.uAlpha.value = b
      mat.uniforms.uBase.value = 0.3
      mat.uniforms.uPulse.value = 3
    })
    const vis = a > 0.001 || b > 0.001 || !state.loaded
    if (group.current) group.current.visible = vis
  })
  return (
    <group ref={group as never}>
      {ins.map((s, i) => (
        <mesh key={'i' + i} geometry={s.geo} material={s.mat} frustumCulled={false} />
      ))}
      {outs.map((s, i) => (
        <mesh key={'o' + i} geometry={s.geo} material={s.mat} frustumCulled={false} />
      ))}
    </group>
  )
}

// ------------------------------------------------------------------ network arcs
export function NetworkArcs() {
  const arcs = useMemo(
    () =>
      Object.values(PROPERTIES).map((p, i) => {
        const a = p.node.clone()
        const b = CROWN.clone()
        const mid = a.clone().lerp(b, 0.5)
        mid.y = Math.max(a.y, b.y) + 30 + i * 4
        const curve = new QuadraticBezierCurve3(a, mid, b)
        const mat = makeStreamMaterial(i % 2 ? '#ffb27a' : '#F8741B')
        mat.uniforms.uDensity.value = 4
        mat.uniforms.uSpeed.value = 0.4
        mat.uniforms.uDir.value = i % 2 ? 1 : -1
        // wide enough to stay above a pixel from the drone shots (thinner arcs crawled and sparkled)
        return { geo: tube(curve, R8FX ? 0.35 : 0.6, 160), mat }
      }),
    [],
  )
  const nodes = useMemo(() => Object.values(PROPERTIES).map((p) => p.node), [])
  const nodeMat = useMemo(() => new MeshBasicMaterial({ color: new Color('#F8741B').multiplyScalar(3), toneMapped: false, transparent: true }), [])
  const group = useRef<Mesh>(null)
  useFrame(() => {
    const l = state.s - CH.network
    const vis = window4(l, 0.15, 0.35, 0.95, 1.25)
    const finalVis = window4(state.s - CH.final, 0.1, 0.5, 2, 3) * 0.6
    const v = Math.max(vis, finalVis)
    arcs.forEach(({ mat }, i) => {
      mat.uniforms.uProgress.value = Math.max(smoothstep(0.2 + i * 0.05, 0.45 + i * 0.05, l), finalVis > 0 ? 1 : 0)
      mat.uniforms.uAlpha.value = v
      mat.uniforms.uBase.value = 0.4
      mat.uniforms.uPulse.value = 2.5
    })
    nodeMat.opacity = v
    if (group.current) group.current.visible = v > 0.001 || !state.loaded
  })
  // not mirrored in the pools (layer 1 is skipped by the water camera): reflected at low resolution the arcs flickered
  useLayoutEffect(() => {
    if (!R8FX) group.current?.traverse((o) => o.layers.set(1))
  }, [])
  return (
    <group ref={group as never}>
      {arcs.map((a, i) => (
        <mesh key={i} geometry={a.geo} material={a.mat} frustumCulled={false} />
      ))}
      {nodes.map((n, i) => (
        <mesh key={'n' + i} position={n} material={nodeMat}>
          <sphereGeometry args={[1.1, 16, 12]} />
        </mesh>
      ))}
    </group>
  )
}
