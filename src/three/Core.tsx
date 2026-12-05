import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, ShaderMaterial } from 'three'
import { GeoBuilder } from './geom'
import { B, ROOF_Y, floorY } from './layout'
import type { Mats } from './materials'
import { U, sky } from './timeOfDay'

const LINE_V = /* glsl */ `
attribute float aAxis; attribute float aPhase;
varying float vCoord; varying float vPhase; varying float vAxis;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vCoord = aAxis < 0.5 ? wp.y : (aAxis < 1.5 ? abs(wp.x) : abs(wp.z));
  vPhase = aPhase; vAxis = aAxis;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`
const LINE_F = /* glsl */ `
uniform float uTime; uniform float uBase; uniform float uPulse; uniform float uAlpha; uniform vec3 uColor; uniform float uSpeed;
varying float vCoord; varying float vPhase; varying float vAxis;
void main(){
  float dir = vAxis < 0.5 ? 1.0 : -1.0;
  float p = fract(vCoord * 0.06 - uTime * uSpeed * dir + vPhase);
  float pulse = smoothstep(0.0, 0.015, p) * (1.0 - smoothstep(0.015, 0.12, p));
  vec3 c = uColor * (uBase + pulse * uPulse);
  gl_FragColor = vec4(c * uAlpha, 1.0);
  #include <colorspace_fragment>
}`

export function makeLineMaterial(additive = false) {
  return new ShaderMaterial({
    vertexShader: LINE_V,
    fragmentShader: LINE_F,
    toneMapped: false,
    transparent: additive,
    depthWrite: !additive,
    blending: additive ? AdditiveBlending : undefined,
    uniforms: {
      uTime: U.uTime,
      uBase: { value: 0.4 },
      uPulse: { value: 3 },
      uAlpha: { value: 1 },
      uSpeed: { value: 0.25 },
      uColor: { value: new Color('#F8741B') },
    },
  })
}

/** adds axis/phase attributes to a built geometry, one value per box (24 verts) */
function tagLines(g: BufferGeometry, perBox: { axis: number; phase: number }[]) {
  const n = g.attributes.position.count
  const axis = new Float32Array(n)
  const phase = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const b = perBox[Math.floor(i / 24)] ?? { axis: 0, phase: 0 }
    axis[i] = b.axis
    phase[i] = b.phase
  }
  g.setAttribute('aAxis', new Float32BufferAttribute(axis, 1))
  g.setAttribute('aPhase', new Float32BufferAttribute(phase, 1))
  return g
}

function buildCore() {
  // --- facade slot lines (the visible spine of the Rushd core)
  const slot = new GeoBuilder()
  const slotTags: { axis: number; phase: number }[] = []
  const add = (gb: GeoBuilder, tags: typeof slotTags, axis: number, phase: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
    gb.span(x0, y0, z0, x1, y1, z1)
    tags.push({ axis, phase })
  }
  for (const [x, ph] of [[-0.62, 0], [0.62, 0.43], [-1.9, 0.71], [1.9, 0.2]] as const) {
    const w = Math.abs(x) > 1 ? 0.035 : 0.06
    add(slot, slotTags, 0, ph, x - w, B.lobbyH - B.slab, B.slotZ + 0.12, x + w, ROOF_Y + 1.2, B.slotZ + 0.17)
  }
  for (let k = 1; k <= B.floors; k++) {
    const y = floorY(k) + 0.6
    // node squares + short branches to the slot walls
    add(slot, slotTags, 0, 0.1 * k, -0.7, y, B.slotZ + 0.11, -0.54, y + 0.16, B.slotZ + 0.18)
    add(slot, slotTags, 0, 0.13 * k, 0.54, y + 1.2, B.slotZ + 0.11, 0.7, y + 1.36, B.slotZ + 0.18)
    if (k % 2 === 0) add(slot, slotTags, 1, 0.07 * k, -2.48, y + 0.05, B.slotZ + 0.12, -0.62, y + 0.09, B.slotZ + 0.16)
    else add(slot, slotTags, 1, 0.07 * k, 0.62, y + 0.05, B.slotZ + 0.12, 2.48, y + 0.09, B.slotZ + 0.16)
  }
  const slotG = tagLines(slot.build(), slotTags)

  // --- shaft lines (inside the building, ridden by the camera)
  const sh = new GeoBuilder()
  const shTags: { axis: number; phase: number }[] = []
  const s = B.shaftHalf - 0.06
  for (const [x, z, ph] of [[-s, -s, 0], [s, -s, 0.3], [-s, s, 0.55], [s, s, 0.8]] as const) {
    add(sh, shTags, 0, ph, x - 0.035, -4.2, z - 0.035, x + 0.035, ROOF_Y + 3.8, z + 0.035)
  }
  for (let k = 0; k <= B.floors + 1; k++) {
    const y = k === 0 ? -0.2 : floorY(k) + 0.02
    add(sh, shTags, 1, 0.2, -s, y, s - 0.02, s, y + 0.03, s + 0.02)
    add(sh, shTags, 1, 0.5, -s, y, -s - 0.02, s, y + 0.03, -s + 0.02)
    add(sh, shTags, 2, 0.1, -s - 0.02, y, -s, -s + 0.02, y + 0.03, s)
    add(sh, shTags, 2, 0.7, s - 0.02, y, -s, s + 0.02, y + 0.03, s)
  }
  const shaftG = tagLines(sh.build(), shTags)

  // --- floor rings (core reveal): every floor's facade edge connects to the core
  const rings = new GeoBuilder()
  const rTags: { axis: number; phase: number }[] = []
  for (let k = 1; k <= B.floors; k++) {
    const y = floorY(k) - 0.24
    const ph = (k * 0.137) % 1
    add(rings, rTags, 1, ph, -14.3, y, B.balconyZ + 0.01, -2.5, y + 0.05, B.balconyZ + 0.05)
    add(rings, rTags, 1, ph + 0.5, 2.5, y, B.balconyZ + 0.01, 14.3, y + 0.05, B.balconyZ + 0.05)
    for (const sx of [-1, 1]) add(rings, rTags, 2, ph + 0.25, sx * 15.31, y, -10, sx * 15.35, y + 0.05, 10)
  }
  const ringG = tagLines(rings.build(), rTags)

  // --- shaft glass + posts + crown
  const posts = new GeoBuilder()
  for (const x of [-B.shaftHalf, B.shaftHalf]) for (const z of [-B.shaftHalf, B.shaftHalf]) posts.span(x - 0.08, -4.2, z - 0.08, x + 0.08, ROOF_Y + 4, z + 0.08)
  // crown ring (open in the middle so the camera can rise through it)
  for (const s of [-1, 1]) {
    posts.span(-B.shaftHalf - 0.2, ROOF_Y + 4, s * B.shaftHalf - 0.2, B.shaftHalf + 0.2, ROOF_Y + 4.35, s * B.shaftHalf + 0.2)
    posts.span(s * B.shaftHalf - 0.2, ROOF_Y + 4, -B.shaftHalf, s * B.shaftHalf + 0.2, ROOF_Y + 4.35, B.shaftHalf)
  }
  const postsG = posts.build()

  const glass = new GeoBuilder()
  const h0 = -4.2
  const h1 = ROOF_Y + 4
  glass.span(-B.shaftHalf, h0, B.shaftHalf - 0.01, B.shaftHalf, h1, B.shaftHalf + 0.01)
  glass.span(-B.shaftHalf, h0, -B.shaftHalf - 0.01, B.shaftHalf, h1, -B.shaftHalf + 0.01)
  glass.span(-B.shaftHalf - 0.01, h0, -B.shaftHalf, -B.shaftHalf + 0.01, h1, B.shaftHalf)
  glass.span(B.shaftHalf - 0.01, h0, -B.shaftHalf, B.shaftHalf + 0.01, h1, B.shaftHalf)
  const glassG = glass.build()

  return { slotG, shaftG, ringG, postsG, glassG }
}

export function Core({ m }: { m: Mats }) {
  const g = useMemo(buildCore, [])
  const slotMat = useMemo(() => makeLineMaterial(), [])
  const shaftMat = useMemo(() => makeLineMaterial(), [])
  const ringMat = useMemo(() => makeLineMaterial(true), [])

  useFrame(() => {
    const n = sky.night
    const boost = U.uCoreBoost.value
    slotMat.uniforms.uBase.value = 0.35 + n * 0.9 + boost * 0.6
    slotMat.uniforms.uPulse.value = 2.5 + n * 2.5 + boost * 2
    slotMat.uniforms.uSpeed.value = 0.22 + boost * 0.15
    // inside the shaft the lines stay a quiet guide, not a neon tunnel
    shaftMat.uniforms.uBase.value = 0.16 + boost * 0.22
    shaftMat.uniforms.uPulse.value = 2.4
    shaftMat.uniforms.uSpeed.value = 0.35
    const rings = U.uRings.value
    ringMat.uniforms.uAlpha.value = rings
    ringMat.uniforms.uBase.value = 0.6
    ringMat.uniforms.uPulse.value = 4
  })

  return (
    <group>
      <mesh geometry={g.slotG} material={slotMat} />
      <mesh geometry={g.shaftG} material={shaftMat} />
      <mesh geometry={g.ringG} material={ringMat} renderOrder={4} />
      <mesh geometry={g.postsG} material={m.darkMetal} castShadow />
      <mesh geometry={g.glassG} material={m.railGlass} renderOrder={2} />
    </group>
  )
}
