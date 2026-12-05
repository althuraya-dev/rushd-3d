import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import {
  Box3,
  Color,
  Frustum,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Plane,
  ShaderMaterial,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Texture,
} from 'three'
import { state } from '../core/store'
import { OLD_LIGHT, R8FX, sky, U } from './timeOfDay'

/**
 * One planar reflection shared by every still-water surface at the same height.
 * The mirrored view is rendered only while a water surface is on screen (exteriors),
 * at a reduced resolution, so interiors pay nothing for it.
 */
export const WATER_Y = -0.04
/** no mirror pass with `?nowater` or in the lite (software-rendered) mode: the pools reflect the sky colours */
const NOWATER = typeof window !== 'undefined' && (/[?&]nowater/.test(window.location.search) || state.soft)

const VERT = /* glsl */ `
uniform mat4 uTexMat;
varying vec4 vRefUv; varying vec3 vWPos;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWPos = wp.xyz;
  vRefUv = uTexMat * wp;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`

const FRAG = /* glsl */ `
uniform sampler2D tRefl; uniform sampler2D tNormal; uniform float uTime; uniform float uHasRefl;
uniform vec3 uDeep; uniform vec3 uSkyH; uniform vec3 uSkyZ; uniform float uNight;
varying vec4 vRefUv; varying vec3 vWPos;
void main(){
  vec2 p = vWPos.xz;
  vec3 n1 = texture2D(tNormal, p * 0.045 + vec2(uTime * 0.006, uTime * 0.004)).xyz * 2.0 - 1.0;
  vec3 n2 = texture2D(tNormal, p * 0.11 + vec2(-uTime * 0.005, uTime * 0.007)).xyz * 2.0 - 1.0;
  vec2 rip = (n1.xy + n2.xy * 0.6);
  vec3 V = normalize(cameraPosition - vWPos);
  float dist = length(cameraPosition - vWPos);
  // ripple distortion fades with distance (still water reads as a mirror far away)
  vec4 ruv = vRefUv;
  ruv.xy += rip * 0.0055 * ruv.w * (1.0 / (1.0 + dist * 0.01));
  vec3 refl = texture2DProj(tRefl, ruv).rgb;
  vec3 skyRefl = mix(uSkyH, uSkyZ, clamp(V.y * 1.6, 0.0, 1.0));
  refl = mix(skyRefl, refl, uHasRefl);
  float cosT = clamp(V.y, 0.0, 1.0);
  float F = 0.02 + 0.98 * pow(1.0 - cosT, 5.0);
  // dark stone basin: reflection dominates, with a little depth colour where we look down into it
  F = clamp(F * 1.25 + 0.18, 0.0, 0.96);
  vec3 col = mix(uDeep, refl * 0.92, F);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

const box = new Box3()
const frustum = new Frustum()
const pm = new Matrix4()

export function makeWaterMaterial(normal: Texture) {
  return new ShaderMaterial({
    // the water sits 1 cm above the desert ground plane: from the drone shots the depth buffer could not
    // separate the two and the pools flickered between water and sand (z-fighting) while the camera moved
    polygonOffset: !R8FX,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      tRefl: { value: null },
      tNormal: { value: normal },
      uTexMat: { value: new Matrix4() },
      uTime: U.uTime,
      uHasRefl: { value: 0 },
      uDeep: { value: new Color('#1c2422') },
      uSkyH: { value: new Color() },
      uSkyZ: { value: new Color() },
      uNight: U.uNight,
    },
  })
}

const registry = new Set<Mesh>()
export function registerWater(m: Mesh | null) {
  if (m) registry.add(m)
}
export function unregisterWater(m: Mesh | null) {
  if (m) registry.delete(m)
}

/** Renders the mirrored scene once per frame (when needed) and feeds every water material */
export function WaterReflector({ material }: { material: ShaderMaterial }) {
  const { gl, scene, camera, size } = useThree()
  const r = useMemo(() => {
    // multisampled on desktop: the mirrored facade (mullions, lit windows) otherwise aliases and the pools sparkle
    const rt = new WebGLRenderTarget(16, 16, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, samples: state.mobile || R8FX ? 0 : 4 })
    const vcam = new PerspectiveCamera()
    return {
      rt,
      vcam,
      plane: new Plane(new Vector3(0, 1, 0), -WATER_Y),
      clip: new Vector4(),
      q: new Vector4(),
      tex: new Matrix4(),
      v: new Vector3(),
      t: new Vector3(),
      look: new Vector3(),
      rot: new Matrix4(),
      skip: 0,
      lastPos: new Vector3(),
    }
  }, [])
  useEffect(() => {
    const k = state.mobile ? 0.25 : R8FX ? 0.36 : 0.5
    const dpr = Math.min(gl.getPixelRatio(), 1.5)
    r.rt.setSize(Math.max(64, Math.round(size.width * dpr * k)), Math.max(64, Math.round(size.height * dpr * k)))
  }, [gl, size, r])
  useEffect(() => () => r.rt.dispose(), [r])

  useFrame(() => {
    const u = material.uniforms
    u.uSkyH.value.copy(sky.horizon).lerp(sky.glow, 0.25)
    u.uSkyZ.value.copy(sky.zenith)
    u.uDeep.value.setRGB(0.05, 0.065, 0.06).lerp(sky.horizon, 0.06)
    // only while a water surface is in view and the camera is above it
    let visible = false
    if (NOWATER) {
      u.uHasRefl.value = 0
      return
    }
    if (camera.position.y > WATER_Y + 0.2) {
      pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      frustum.setFromProjectionMatrix(pm)
      for (const m of registry) {
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
        box.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld)
        if (frustum.intersectsBox(box)) {
          visible = true
          break
        }
      }
    }
    u.uHasRefl.value = visible ? 1 : 0
    if (!visible) return
    // phones refresh the mirror every other frame only while the camera rests; while it moves
    // (scrolling) a stale mirror lags one frame behind the view and the reflections judder
    const cam = camera as PerspectiveCamera
    const moved = r.lastPos.distanceToSquared(cam.position) > 1e-4
    // desktop: while the camera only breathes (< 1 cm a frame) the mirror refreshes every other frame
    const resting = r.lastPos.distanceToSquared(cam.position) < 1e-4 * 1e-0 && !state.fast
    r.lastPos.copy(cam.position)
    r.skip++
    if ((state.mobile ? !moved : resting) && r.skip % 2 === 1 && u.tRefl.value) return
    const { vcam, v, t, look, rot, clip, q, tex } = r
    // mirror the camera about the water plane
    v.copy(cam.position)
    v.y = 2 * WATER_Y - v.y
    rot.extractRotation(cam.matrixWorld)
    look.set(0, 0, -1).applyMatrix4(rot).add(cam.position)
    t.copy(look)
    t.y = 2 * WATER_Y - t.y
    vcam.position.copy(v)
    vcam.up.set(0, 1, 0).applyMatrix4(rot)
    vcam.up.y = -vcam.up.y
    vcam.lookAt(t)
    vcam.far = cam.far
    vcam.near = cam.near
    vcam.updateMatrixWorld()
    vcam.projectionMatrix.copy(cam.projectionMatrix)
    tex.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
    tex.multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse)
    u.uTexMat.value.copy(tex)
    // oblique near plane = the water plane (nothing below the surface is reflected)
    const pl = r.plane.clone().applyMatrix4(vcam.matrixWorldInverse)
    clip.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant)
    const e = vcam.projectionMatrix.elements
    q.x = (Math.sign(clip.x) + e[8]) / e[0]
    q.y = (Math.sign(clip.y) + e[9]) / e[5]
    q.z = -1
    q.w = (1 + e[10]) / e[14]
    clip.multiplyScalar(2 / clip.dot(q))
    e[2] = clip.x
    e[6] = clip.y
    e[10] = clip.z + 1
    e[14] = clip.w
    vcam.projectionMatrixInverse.copy(vcam.projectionMatrix).invert()

    registry.forEach((m) => (m.visible = false))
    const prevTarget = gl.getRenderTarget()
    // the mirrored pass must never consume a pending shadow refresh: it renders with a camera that
    // only sees layer 0, so the city (layer 1) would drop out of the shadow map until the next refresh
    const auto = gl.shadowMap.autoUpdate
    const pending = gl.shadowMap.needsUpdate
    gl.shadowMap.autoUpdate = false
    if (!OLD_LIGHT) gl.shadowMap.needsUpdate = false
    gl.setRenderTarget(r.rt)
    gl.clear(true, true, false)
    gl.render(scene, vcam)
    gl.setRenderTarget(prevTarget)
    gl.shadowMap.autoUpdate = auto
    if (!OLD_LIGHT) gl.shadowMap.needsUpdate = pending
    registry.forEach((m) => (m.visible = true))
    u.tRefl.value = r.rt.texture
  }, -0.5)
  return null
}
