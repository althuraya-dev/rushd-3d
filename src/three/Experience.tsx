import { PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, HueSaturation, Noise, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { N8AOPostPass } from 'n8ao'
import { Grade } from './grade'
import { ToneMappingMode } from 'postprocessing'
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ACESFilmicToneMapping, Color, DirectionalLight, Group, Object3D, PCFShadowMap, Quaternion, SRGBColorSpace, Vector2, Vector3, WebGLRenderTarget } from 'three'
import { CH } from '../core/chapters'
import { smoothstep, window4 } from '../core/math'
import { emit, state } from '../core/store'
import { CameraRig, todAt } from './CameraRig'
import { City } from './City'
import { Riyadh } from './Riyadh'
import { Core } from './Core'
import { Landscape } from './Landscape'
import { LabelProjector } from './Labels'
import { NAMED } from './layout'
import { Lobby } from './Lobby'
import { getMats } from './materials'
import { Rooftop } from './Rooftop'
import { Service } from './Service'
import { ChannelStreams, HeroSignal, NetworkArcs } from './Signals'
import { SkyAndEnv, skyEnv } from './Sky'
import { collectMaterials, compileMaterials, compileObject, linearTarget, warmPMREM } from './warmup'
import { coreBoost, heroCycle, NIGHT_SLOTS, nightSlotVis } from './story'
import { useTex } from './textures'
import { lightYaw, OLD_LIGHT, R8FX, R8SH, sky, U, updateSky } from './timeOfDay'
import { Tower } from './Tower'
import { Unit } from './Unit'
import { liteMaterials, syncLite } from './lite'

/** Central per-frame driver: time, time-of-day, shared shader uniforms */
function Driver() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const liteTick = useRef(0)
  useFrame((_, dt) => {
    if (SOFT) {
      // lite mode: keep the Lambert copies in step with the animated originals (and catch late mounts)
      if (state.loaded && ++liteTick.current % 30 === 0) liteMaterials(scene)
      syncLite()
    }
    const d = state.dbgFreeze ? 0 : Math.min(dt, 0.1)
    state.time += d
    if (state.loaded) state.heroClock += d
    const tod = state.dbgTod ?? todAt(state.s)
    state.tod = tod
    // the drone shot over the district looks down-sun: turn the key light to the side there so every
    // building, wall and tree throws a readable shadow (eased in and out while the camera travels)
    lightYaw.value = R8FX ? 0 : 1.35 * window4(state.s - CH.network, 0.22, 0.42, 1.05, 1.35)
    updateSky(tod)
    state.night = sky.night
    U.uTime.value = state.time
    U.uNight.value = sky.night
    U.uLitRatio.value = 0.05 + sky.night * 0.5 + 0.24 * (1 - smoothstep(0.45, 1.0, state.s))
    U.uDayAmb.value.copy(sky.horizon).lerp(sky.zenith, 0.3).multiplyScalar(0.18 + sky.env * 0.32)
    U.uCoreBoost.value = coreBoost(state.s)
    U.uRings.value = window4(state.s - CH.core, 0.1, 0.35, 0.95, 1.1) + window4(state.s - CH.final, 0.3, 0.7, 2, 3) * 0.5
    gl.toneMappingExposure = sky.exposure

    // windows that light up with story events
    const act = U.uActive.value
    act.forEach((a) => a.set(-999, 0, 0, 0))
    let k = 0
    const hero = heroCycle(state.heroClock)
    if (state.s < 0.7 && hero.idx === 5) act[k++].set(NAMED.studio5.code, 1, 0, 0)
    if (state.s < 0.7 && hero.idx === 3) act[k++].set(NAMED.loft3.code, 0.8, 0, 0)
    NIGHT_SLOTS.forEach((slot, si) => {
      const amt = Math.max(nightSlotVis(state.s, state.heroClock, si, 0), nightSlotVis(state.s, state.heroClock, si, 1))
      if (amt > 0.01 && k < 4) act[k++].set(NAMED[slot.unit as keyof typeof NAMED].code, amt, 0, 0)
    })
  }, -3)
  return null
}

const SHADOW_TARGET = [0, 18, 14] as const

function Lights() {
  const light = useRef<DirectionalLight>(null)
  const gl = useThree((s) => s.gl)
  const target = useMemo(() => {
    const o = new Object3D()
    o.position.set(...SHADOW_TARGET)
    return o
  }, [])
  const lastDir = useMemo(() => new Vector3(0, -1, 0), [])
  const lastTod = useRef(-1)
  const skip = useRef(0)
  const wideRef = useRef(false)
  const pendingRef = useRef(false)
  useEffect(() => {
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
  }, [gl])
  useFrame(() => {
    const l = light.current
    if (!l) return
    // Drone shots: the shadow frustum widens to cover the district around the property (4096 map,
    // ~0.19 m texels) so every villa, wall and tree casts its shadow; close shots keep the tight frustum.
    const s = state.s
    const wide = !state.mobile && sky.night < 0.5 && ((s > CH.core + 0.08 && s < CH.money + 0.12) || s > CH.network + 0.36)
    if (wide !== wideRef.current) {
      wideRef.current = wide
      state.wideShadow = wide
      const cam = l.shadow.camera
      const R = wide ? 300 : 62
      cam.left = -R
      cam.right = R
      cam.top = R
      cam.bottom = wide ? -R : -48
      cam.far = wide ? 1500 : 360
      cam.updateProjectionMatrix()
      // 2048 for the drone shots too: refreshing a 4096 depth map cost integrated GPUs a full second per frame
      const size = 2048
      if (l.shadow.mapSize.x !== size) {
        l.shadow.mapSize.set(size, size)
        l.shadow.map?.dispose()
        l.shadow.map = null
      }
      l.shadow.normalBias = wide ? 0.3 : 0.045
      target.position.set(wide ? 0 : SHADOW_TARGET[0], wide ? 0 : SHADOW_TARGET[1], wide ? -20 : SHADOW_TARGET[2])
      target.updateMatrixWorld()
      gl.shadowMap.needsUpdate = true
    }
    if (wide) l.position.copy(target.position).addScaledVector(sky.lightDir, 700)
    else l.position.set(SHADOW_TARGET[0], SHADOW_TARGET[1], SHADOW_TARGET[2]).addScaledVector(sky.lightDir, 160)
    l.color.copy(sky.sunColor)
    l.intensity = sky.sunI
    // The shadow map is refreshed whenever the light has actually turned (a fraction of a texel's
    // worth), every frame while the time of day moves. Refreshing it in coarse steps made every
    // shadow in view jump a few centimetres at each step: the flicker seen while scrolling.
    skip.current++
    const turn = lastDir.angleTo(sky.lightDir)
    // (every frame while it turns: refreshing every other frame moved the shadows in 30 Hz steps).
    // The wide drone-shot map refreshes once the light has turned 0.0004 rad: with 0.19 m texels that
    // moves no shadow edge by even a tenth of a texel, and it stops the district being re-rendered into
    // the 4096 map on every frame of the camera's easing tail.
    // while the camera is flying far (a nav jump, a fast fling) the shadows wait: one refresh when it settles
    if (state.fast && !OLD_LIGHT) {
      if (turn > 0.00002) pendingRef.current = true
    } else if (pendingRef.current || (OLD_LIGHT ? Math.abs(state.tod - lastTod.current) > (sky.night > 0.6 ? 0.05 : 0.0025) : (R8SH ? turn > 0.00015 && (skip.current >= 2 || turn > 0.01) : (wideRef.current ? turn > 0.003 && skip.current >= 3 : turn > 0.00002)))) {
      pendingRef.current = false
      lastTod.current = state.tod
      skip.current = 0
      lastDir.copy(sky.lightDir)
      gl.shadowMap.needsUpdate = true
    }
  }, -1)
  const size = state.mobile ? 1024 : 2048
  return (
    <>
      <primitive object={target} />
      <directionalLight
        ref={light}
        target={target}
        castShadow={!state.mobile && !SOFT}
        shadow-mapSize={[size, size]}
        shadow-camera-left={-62}
        shadow-camera-right={62}
        shadow-camera-top={62}
        shadow-camera-bottom={-48}
        shadow-camera-near={10}
        shadow-camera-far={360}
        shadow-bias={-0.0003}
        shadow-normalBias={0.045}
        shadow-radius={3}
      />
    </>
  )
}

/** Set by <Experience/>: starts the render loop once every program is ready */
const loop = { start: () => undefined as void, composer: null as unknown }
const jobs: Promise<unknown>[] = []
let lateFrom = 0

function World() {
  const tex = useTex()
  if (DEBUG && !state.loaded) console.info('[rushd] world render at', Math.round(performance.now()))
  const m = useMemo(() => getMats(tex), [tex])
  const frames = useRef(-1)
  const { gl, scene, camera } = useThree()
  const phase = useRef<'compiling' | 'warm' | 'done'>('compiling')

  // All programs (world, sky, post) are created up front and compiled in parallel by the driver
  // (KHR_parallel_shader_compile); the render loop starts only when they are ready, so no frame stalls.
  useLayoutEffect(() => {
    if (state.loaded) {
      phase.current = 'done'
      return
    }
    if (DEBUG) console.info('[rushd] world mounted at', Math.round(performance.now()))
    if (SOFT) liteMaterials(scene)
    let alive = true
    const t0 = performance.now()
    const cc = camera.clone()
    cc.layers.enableAll()
    // desktop draws into the composer's targets (linear); mobile draws to the screen, plus the water reflection
    const targets = SOFT ? [null] : !POST ? [null, linearTarget()] : [linearTarget()]
    // wait (briefly) for the composer to attach its passes, then create every program at once
    let id = 0
    const go = () => {
      const c = loop.composer as { passes?: unknown[] } | null
      if (POST && !c?.passes?.some((p) => (p as { name?: string }).name === 'EffectPass') && performance.now() - t0 < 2500) {
        id = window.setTimeout(go, 30)
        return
      }
      // upload every texture (and build its mipmaps) while the driver compiles the programs,
      // instead of stalling the first frames on it
      for (const t of Object.values(tex)) gl.initTexture(t)
      jobs.push(compileObject(gl, scene, cc, null, targets))
      if (c?.passes) {
        const mats = collectMaterials(c.passes)
        if (DEBUG) console.info('[rushd] post materials', mats.size, c.passes.length)
        jobs.push(compileMaterials(gl, mats, [linearTarget(), null]))
      }
      Promise.all(jobs).then(() => {
        if (!alive) return
        if (DEBUG) console.info('[rushd] programs compiled in', Math.round(performance.now() - t0), 'ms', gl.info.programs?.length, gl.info.programs?.filter((p) => p.name).map((p) => p.name + ':' + p.cacheKey.slice(0, 400)).join(' // '))
        phase.current = 'warm'
        frames.current = 0
        lateFrom = gl.info.programs?.length ?? 0
        loop.start()
      })
    }
    id = window.setTimeout(go, 0)
    return () => {
      alive = false
      window.clearTimeout(id)
    }
  }, [gl, scene, camera, tex])

  useFrame(() => {
    if (phase.current !== 'warm') return
    // the shadow map is static; refresh it while the world first appears
    frames.current++
    gl.shadowMap.needsUpdate = true
    // mark the world as ready after the first frames have been drawn (shadow programs, texture uploads)
    if (frames.current > 2) {
      phase.current = 'done'
      if (!state.loaded) {
        if (DEBUG) console.info('[rushd] loaded at', Math.round(performance.now()), gl.info.programs?.length, gl.info.programs?.slice(lateFrom).map((p) => (p.name || '?') + ':' + p.cacheKey.slice(0, 400)).join(' // '))
        state.loaded = true
        emit()
      }
    }
  })
  return (
    <>
      <Tower m={m} />
      <Core m={m} />
      <Rooftop m={m} />
      <Landscape m={m} tex={tex} />
      <City m={m} tex={tex} />
      <Riyadh m={m} />
      {SOFT ? (
        <SoftCull>
          <Lobby m={m} />
          <Unit m={m} />
        </SoftCull>
      ) : (
        <>
          <Lobby m={m} />
          <Unit m={m} />
        </>
      )}
      <Service m={m} />
      <HeroSignal />
      <ChannelStreams />
      <NetworkArcs />
    </>
  )
}

/**
 * Lite mode only: the lobby and the unit interiors are skipped while the camera is far away (outside, the
 * unit is never seen and the lobby is a few pixels): half of the draw calls of the exterior shots.
 */
const UNIT_C = new Vector3(-5.5, 26, 6)
const LOBBY_C = new Vector3(0, 3, -1)
function SoftCull({ children }: { children: React.ReactNode[] }) {
  const lobby = useRef<Group>(null)
  const unit = useRef<Group>(null)
  useFrame(({ camera }) => {
    if (!state.loaded) return
    if (lobby.current) lobby.current.visible = camera.position.distanceTo(LOBBY_C) < 140
    if (unit.current) unit.current.visible = camera.position.distanceTo(UNIT_C) < 30
  })
  return (
    <>
      <group ref={lobby}>{children[0]}</group>
      <group ref={unit}>{children[1]}</group>
    </>
  )
}

/** Warms the sky + PMREM programs while textures are still decoding */
function EarlyWarmup() {
  const gl = useThree((s) => s.gl)
  useLayoutEffect(() => {
    if (SOFT) return
    warmPMREM(gl)
    if (skyEnv.scene && skyEnv.cam) jobs.push(compileObject(gl, skyEnv.scene, skyEnv.cam.children[0] as never, null, [linearTarget()]))
  }, [gl])
  return null
}

/** desktop post-processing (MSAA half-float target + bloom). `?lite`: render straight to the canvas
 *  (native MSAA, tone mapping in the materials, CSS vignette) like the phones do */
const LITE = typeof window !== 'undefined' && /[?&]lite/.test(window.location.search)
/** software WebGL (WARP / SwiftShader): the lite 3D mode - no post, no shadow maps, low resolution */
export const SOFT = state.soft
export const POST = !state.mobile && !LITE && !SOFT
/** software rendering draws every pixel on the CPU: a low internal resolution, upscaled by the browser */
/** (fixed: a resize reallocates every buffer, a visible stall on the CPU rasteriser) */
const SOFT_PIXELS = 220000
const SOFT_DPR = Math.min(0.75, Math.max(0.3, +Math.sqrt(SOFT_PIXELS / Math.max(1, window.innerWidth * window.innerHeight)).toFixed(2)))
/** the canvas itself: sharp stills whenever the camera rests (moving frames go through the small target) */
const SOFT_HI_PIXELS = 1000000
const SOFT_HI = Math.min(1, window.devicePixelRatio, Math.max(SOFT_DPR, +Math.sqrt(SOFT_HI_PIXELS / Math.max(1, window.innerWidth * window.innerHeight)).toFixed(2)))

/** lite mode renderer: while the camera moves, draw into a small target (tone mapping and sRGB
 *  applied - flagged like an XR target so the same programs are used) and stretch it onto the canvas
 *  with a linear blit; once the camera rests, redraw the canvas at full resolution a couple of times a second */
function SoftRender() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const r = useMemo(() => {
    const rt = new WebGLRenderTarget(4, 4, { depthBuffer: true, stencilBuffer: false, colorSpace: SRGBColorSpace })
    ;(rt as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true
    return { rt, buf: new Vector2(), pos: new Vector3(), quat: new Quaternion(), moved: -1e9, hi: 0, hiCount: 0 }
  }, [])
  useEffect(() => () => r.rt.dispose(), [r])
  useFrame(() => {
    const now = performance.now()
    const moving = r.pos.distanceToSquared(camera.position) > 1e-4 || 1 - Math.abs(r.quat.dot(camera.quaternion)) > 1e-7
    r.pos.copy(camera.position)
    r.quat.copy(camera.quaternion)
    if (moving) r.moved = now
    if (state.loaded && now - r.moved > 180) {
      // at rest: the first sharp frame at once, then a slow refresh for the ambient motion
      if (r.hiCount > 0 && now - r.hi < 600) return
      r.hi = now
      r.hiCount++
      gl.setRenderTarget(null)
      gl.render(scene, camera)
      return
    }
    r.hiCount = 0
    gl.getDrawingBufferSize(r.buf)
    const k = SOFT_DPR / SOFT_HI
    const w = Math.max(1, Math.round(r.buf.x * k))
    const h = Math.max(1, Math.round(r.buf.y * k))
    if (r.rt.width !== w || r.rt.height !== h) r.rt.setSize(w, h)
    gl.setRenderTarget(r.rt)
    gl.render(scene, camera)
    gl.setRenderTarget(null)
    const ctx = gl.getContext() as WebGL2RenderingContext
    const fb = (gl.properties.get(r.rt) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer
    ctx.bindFramebuffer(ctx.READ_FRAMEBUFFER, fb)
    ctx.bindFramebuffer(ctx.DRAW_FRAMEBUFFER, null)
    ctx.blitFramebuffer(0, 0, w, h, 0, 0, r.buf.x, r.buf.y, ctx.COLOR_BUFFER_BIT, ctx.LINEAR)
    gl.resetState()
  }, 1)
  return null
}
const DEBUG = typeof window !== 'undefined' && /[?&]debug/.test(window.location.search)

/** ambient occlusion: the contact darkening in corners, under ledges and between objects that a
 *  real photograph has (half resolution, depth-aware upsampled). `?noao` turns it off for A/B */
const NOAO = typeof window !== 'undefined' && /[?&]noao/.test(window.location.search)
function AO() {
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const pass = useMemo(() => {
    const p = new N8AOPostPass(scene, camera, 1, 1)
    Object.assign(p.configuration, {
      aoSamples: 10,
      denoiseSamples: 6,
      denoiseRadius: 10,
      aoRadius: 1.6,
      distanceFalloff: 0.9,
      intensity: 2.4,
      color: new Color('#2b1f15'),
      halfRes: false,
    })
    return p
  }, [scene, camera])
  useEffect(() => () => pass.dispose?.(), [pass])
  return <primitive object={pass} />
}

function Effects({ tier, ao }: { tier: number; ao: boolean }) {
  const msaa = /[?&]msaa0/.test(location.search) ? 0 : /[?&]msaa2/.test(location.search) ? 2 : tier >= 2 ? 4 : 0
  const fx = [
    ...(ao ? [<AO key="ao" />] : []),
    // the AO composite (and tier 1 without MSAA) leaves stair-stepped edges: SMAA smooths them
    ...(ao || msaa === 0 ? [<SMAA key="smaa" />] : []),
    <Bloom key="bloom" mipmapBlur levels={5} luminanceThreshold={1.0} luminanceSmoothing={0.2} intensity={0.65} radius={0.72} />,
    <ToneMapping key="tm" mode={ToneMappingMode.ACES_FILMIC} />,
    // photographic grade: a touch more contrast and colour depth than the flat render gives
    <Grade key="grade" amount={0.2} />,
    <HueSaturation key="hs" saturation={0.07} />,
    <Vignette key="vig" offset={0.32} darkness={0.42} />,
    // a whisper of sensor grain: breaks the too-clean CG gradients the way a real photo does
    <Noise key="grain" premultiply opacity={0.12} />,
  ]
  return (
    <EffectComposer
      key={tier + (ao ? 'a' : '')}
      ref={(c: unknown) => {
        loop.composer = c
      }}
      multisampling={msaa}
      enableNormalPass={false}
    >
      {fx}
    </EffectComposer>
  )
}

export function Experience() {
  const [tier, setTier] = useState(state.tier)
  // ambient occlusion is the first thing a struggling GPU gives up, before any sharpness
  const [ao, setAo] = useState(!NOAO && state.tier >= 2)
  const aoRef = useRef(ao)
  aoRef.current = ao
  const [frameloop, setFrameloop] = useState<'never' | 'always'>(state.loaded ? 'always' : 'never')
  loop.start = () => setFrameloop('always')
  const dprQ = /[?&]dpr=([\d.]+)/.exec(window.location.search)
  const dprRef = useRef(1)
  const [dpr, setDpr] = useState(dprQ ? +dprQ[1] : SOFT ? SOFT_HI : state.mobile ? Math.min(1.5, window.devicePixelRatio) : Math.min(1.75, window.devicePixelRatio))
  dprRef.current = dpr
  useEffect(() => {
    document.documentElement.classList.toggle('gl-lite', !POST && !state.mobile)
    document.documentElement.classList.toggle('gl-soft', SOFT)
  }, [])
  useEffect(() => {
    const nudge = () => window.dispatchEvent(new Event('resize'))
    const r = requestAnimationFrame(nudge)
    const t = window.setTimeout(nudge, 400)
    return () => {
      cancelAnimationFrame(r)
      window.clearTimeout(t)
    }
  }, [])
  return (
    <Canvas
      className="webgl"
      dpr={dpr}
      frameloop={frameloop}
      shadows={state.mobile || SOFT || /[?&]noshadow/.test(location.search) ? false : { type: PCFShadowMap }}
      gl={{ antialias: !POST && !SOFT, powerPreference: 'high-performance', stencil: false, alpha: false }}
      camera={{ fov: 42, near: 0.15, far: 5000, position: [30, 6, 90] }}
      resize={{ scroll: false }}
      onCreated={({ gl, scene, camera }) => {
        camera.layers.enable(1)
        gl.toneMapping = ACESFilmicToneMapping
        // shader info-log queries force synchronous waits on every program (seconds on integrated GPUs)
        gl.debug.checkShaderErrors = import.meta.env.DEV
        if (DEBUG) Object.assign(window, { __gl: gl, __scene: scene, __state: state, __sky: sky, __cam: camera })
        if (DEBUG) console.info('[rushd] canvas created at', Math.round(performance.now()))
        // The canvas can be measured before layout settles (lazy chunk), which leaves it
        // waiting for a resize/scroll before the first frame. Nudge a re-measure.
        requestAnimationFrame(() => window.dispatchEvent(new Event('resize')))
        setTimeout(() => window.dispatchEvent(new Event('resize')), 300)
      }}
    >
      {/* wide hysteresis + a flip-flop limit: quality settles once instead of pumping between
          resolutions while the frame rate dips during scrolling */}
      {!SOFT && <PerformanceMonitor
        bounds={() => (SOFT ? [16, 32] : state.mobile ? [38, 58] : [32, 50])}
        flipflops={3}
        onDecline={() => {
          if (aoRef.current) {
            setAo(false)
            return
          }
          // weak GPUs first trade a little 3D sharpness (down to 0.75 of a CSS pixel; the UI stays crisp),
          // and only then the multisampling
          const floor = SOFT ? Math.max(0.25, SOFT_DPR - 0.15) : state.mobile ? 1 : 0.75
          const atFloor = dprRef.current <= floor + 0.01
          setDpr((d) => Math.max(floor, +(d - 0.15).toFixed(2)))
          if (atFloor)
            setTier((t) => {
              const n = Math.max(state.mobile ? 0 : 1, t - 1)
              state.tier = n
              return n
            })
        }}
        onIncline={() => setDpr((d) => Math.min(SOFT ? SOFT_DPR + 0.1 : state.mobile ? 1.5 : 1.75, window.devicePixelRatio, +(d + 0.15).toFixed(2)))}
      />}
      <Driver />
      <CameraRig />
      <SkyAndEnv />
      <EarlyWarmup />
      <Lights />
      <Suspense fallback={null}>
        <World />
      </Suspense>
      <LabelProjector />
      {SOFT && !/[?&]nosoftrt/.test(location.search) && <SoftRender />}
      {POST && !/nofx/.test(location.search) && <Effects tier={tier} ao={ao && tier >= 2} />}
    </Canvas>
  )
}
