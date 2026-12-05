import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  BackSide,
  Color,
  CubeCamera,
  FogExp2,
  HemisphereLight,
  HalfFloatType,
  Mesh,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  WebGLCubeRenderTarget,
} from 'three'
import { state } from '../core/store'
import { R8ENV, OLD_LIGHT, sky } from './timeOfDay'

const VERT = /* glsl */ `
varying vec3 vDir;
void main(){
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`

const FRAG = /* glsl */ `
uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uGlow; uniform vec3 uSunColor; uniform vec3 uSunDir; uniform vec3 uGround;
uniform float uSunVis; uniform float uNight; uniform float uTime; uniform float uGain; uniform float uDisc;
varying vec3 vDir;
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=0.5; float s=0.0; for(int i=0;i<SKY_OCT;i++){ s+=a*vnoise(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
void main(){
  vec3 d = normalize(vDir);
  float hy = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uZenith, pow(hy, 0.3));
  // daylight sky: the band between the warm horizon and the blue zenith stays a clean pale blue
  // (a straight peach-to-blue blend reads lavender)
  vec3 lum = vec3(dot(col, vec3(0.2126, 0.7152, 0.0722)));
  float band = smoothstep(0.03, 0.35, hy) * (1.0 - uNight);
  col = mix(col, mix(lum, col, 1.15) * vec3(0.9, 1.0, 1.06), band * 0.75);
  float sd = max(dot(d, normalize(uSunDir)), 0.0);
  float sideGlow = pow(sd, 2.2) * exp(-hy * 3.0);
  col = mix(col, uGlow, clamp(sideGlow * 1.1 + pow(sd, 2.0) * exp(-hy * 10.0) * 0.45, 0.0, 1.0) * (0.25 + 0.75 * uSunVis));
  col = mix(col, uHorizon * 1.04, exp(-hy * 16.0) * 0.45);
  // cirrus streaks
  vec2 cp = d.xz / (hy + 0.15);
  cp = vec2(cp.x * 0.55 + cp.y * 0.25, cp.y * 1.6 - cp.x * 0.3) + vec2(uTime * 0.006, 0.0);
  float c = fbm(cp * 0.9) * 0.75 + fbm(cp * vec2(0.6, 3.5) + 3.1) * 0.35;
  c = smoothstep(0.55, 0.92, c) * smoothstep(0.02, 0.22, hy) * (1.0 - smoothstep(0.55, 0.95, hy));
  vec3 cloudLit = mix(mix(uHorizon, vec3(1.0), 0.25), uGlow * 1.15, clamp(pow(sd, 1.5) * 1.2, 0.0, 1.0));
  cloudLit = mix(cloudLit, uZenith * 1.6 + vec3(0.012, 0.012, 0.02), uNight);
  col = mix(col, cloudLit, c * 0.7);
  // sun
  float disc = smoothstep(0.99935, 0.99965, sd);
  col += uSunColor * (disc * 18.0 + pow(sd, 600.0) * 4.0 + pow(sd, 60.0) * 0.35) * uSunVis * uDisc;
  // stars
  vec3 sp = d * 380.0; vec3 id = floor(sp);
  float hs = fract(sin(dot(id, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  float star = step(0.9978, hs) * smoothstep(0.45, 0.0, length(fract(sp) - 0.5));
  col += vec3(0.85, 0.9, 1.0) * star * uNight * smoothstep(0.06, 0.35, hy) * (0.55 + 0.45 * sin(uTime * 1.7 + hs * 60.0)) * 1.4;
  if (d.y < 0.0) col = mix(uHorizon * 0.92, uGround, smoothstep(0.0, -0.2, d.y));
  gl_FragColor = vec4(col * uGain, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export function makeSkyMaterial() {
  return new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: BackSide,
    depthWrite: false,
    // (lite software mode: two cloud octaves instead of five - the dome fills half the frame)
    defines: { SKY_OCT: state.soft ? 2 : 5 },
    fog: false,
    uniforms: {
      uZenith: { value: new Color() },
      uHorizon: { value: new Color() },
      uGlow: { value: new Color() },
      uSunColor: { value: new Color() },
      uGround: { value: new Color() },
      uSunDir: { value: new Vector3(0, 1, 0) },
      uSunVis: { value: 1 },
      uNight: { value: 0 },
      uTime: { value: 0 },
      uGain: { value: 1 },
      uDisc: { value: 1 },
    },
  })
}

const SAND = new Color('#b89870')
/** lite mode: hemisphere-light strength standing in for the environment map */
const SOFT_AMB = 2.2

/** the environment scene, exposed so its program can be compiled with everything else */
export const skyEnv: { scene: Scene | null; cam: CubeCamera | null } = { scene: null, cam: null }

function syncSky(m: ShaderMaterial, gain: number, disc: number) {
  const u = m.uniforms
  u.uZenith.value.copy(sky.zenith)
  u.uHorizon.value.copy(sky.horizon)
  u.uGlow.value.copy(sky.glow)
  u.uSunColor.value.copy(sky.sunColor)
  u.uSunDir.value.copy(sky.sunDir)
  u.uSunVis.value = sky.sunVisible
  u.uNight.value = sky.night
  u.uTime.value = state.time
  u.uGain.value = gain
  u.uDisc.value = disc
  u.uGround.value.copy(SAND).multiplyScalar(0.12 + sky.sunI * 0.06 * sky.sunVisible).lerp(sky.fog, 0.35)
}

/** Sky dome + environment lighting generated from the same sky (re-rendered when the time of day moves) */
export function SkyAndEnv() {
  const { gl, scene, camera } = useThree()
  const dome = useRef<Mesh>(null)
  const mat = useMemo(makeSkyMaterial, [])
  const env = useMemo(() => {
    const envMat = makeSkyMaterial()
    const envScene = new Scene()
    envScene.add(new Mesh(new SphereGeometry(10, 32, 16), envMat))
    // the environment is a smooth sky gradient: 64 px faces carry it fully at a quarter of the cost
    const rt = new WebGLCubeRenderTarget(state.soft ? 32 : 64, { type: HalfFloatType })
    const cam = new CubeCamera(0.1, 100, rt)
    skyEnv.scene = envScene
    skyEnv.cam = cam
    return { envMat, envScene, rt, cam, last: -1, frame: 0 }
  }, [])

  const hemi = useRef<HemisphereLight>(null)
  useEffect(() => {
    // lite (software) mode: no environment map at all (no cube / PMREM passes, no per-pixel IBL):
    // a hemisphere light carries the same sky and ground colours
    scene.environment = state.soft ? null : env.rt.texture
    scene.fog = new FogExp2(new Color('#e6cbb0'), 0.0011)
    return () => {
      scene.environment = null
      scene.fog = null
      env.rt.dispose()
    }
  }, [scene, env])

  useFrame(() => {
    syncSky(mat, 1.08, 1)
    if (dome.current) dome.current.position.copy(camera.position)
    // re-render environment when the light changes enough
    // small steps (a few per second of scrolling) so the ambient light glides instead of popping
    // Refreshed on every frame in which the light has moved at all: refreshing it in steps (every
    // ~0.001 of the day) made the whole ambient light pulse a few times a second while scrolling.
    // (and at most every other frame: on a slow GPU a refresh on every frame of the camera's easing
    // tail used to hold the frame rate down so far that the camera never settled)
    env.frame++
    // (paused while the camera flies far: one refresh when it settles)
    // lite (software) mode: a cube + PMREM refresh is ~100 extra passes - only on real changes of the light
    const envStep = state.soft ? 0.15 : OLD_LIGHT ? (sky.night > 0.9 ? 0.04 : 0.004) : R8ENV ? (sky.night > 0.9 ? 0.01 : 0.0008) : 0.0001
    if (state.soft) {
      const h = hemi.current
      if (h) {
        h.color.copy(sky.horizon).lerp(sky.zenith, 0.5)
        h.groundColor.copy(SAND).multiplyScalar(0.35).lerp(sky.horizon, 0.4)
        h.intensity = sky.env * SOFT_AMB
      }
    } else if (env.last < 0 || (!state.fast && Math.abs(state.tod - env.last) > envStep && env.frame >= 2)) {
      env.frame = 0
      env.last = state.tod
      syncSky(env.envMat, 1.0, 0.12)
      env.cam.update(gl, env.envScene)
      env.rt.texture.needsPMREMUpdate = true
    }
    scene.environmentIntensity = sky.env
    const fog = scene.fog as FogExp2
    if (fog) {
      fog.color.copy(sky.fog)
      // thinner haze from altitude (rooftop / drone shots look across the city, not into a wall of dust)
      const alt = Math.min(1, Math.max(0, (camera.position.y - 20) / 70))
      fog.density = (0.0008 - sky.night * 0.0002) * (1 - 0.55 * alt)
    }
  }, -1)

  return (
    <>
    {state.soft && <hemisphereLight ref={hemi} />}
    <mesh ref={dome} material={mat} frustumCulled={false} renderOrder={-10}>
      <sphereGeometry args={[3000, 48, 24]} />
    </mesh>
    </>
  )
}
