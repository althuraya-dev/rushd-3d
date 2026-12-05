import { useSyncExternalStore } from 'react'

export type Lang = 'ar' | 'en'

/**
 * Global mutable state shared between the DOM layer and the WebGL world.
 * Hot values (scroll, s, time) are read per-frame and never trigger React renders.
 * Cold values (lang, chapter, loaded, menu) notify subscribers.
 */
export const state = {
  /** scroll position expressed in chapter units (chapter index + local progress) */
  scrollS: 0,
  /** damped chapter position the camera actually follows */
  s: 0,
  time: 0,
  /** seconds since the world became visible (drives the hero event loop) */
  heroClock: 0,
  lang: 'ar' as Lang,
  mobile: false,
  /** 0 = low, 1 = medium, 2 = high */
  tier: 2,
  chapter: 0,
  loaded: false,
  reducedMotion: false,
  /** no usable GPU: show pre-rendered stills instead of the live world */
  fallback: false,
  /** software WebGL (WARP / SwiftShader / llvmpipe): the live world runs in the lite 3D mode */
  soft: false,
  pointer: { x: 0, y: 0 },
  /** world-derived values written by the frame driver */
  tod: 0,
  /** debug: overrides the time of day (flicker probe) */
  dbgTod: null as number | null,
  /** debug: drives the camera position directly (no damping) and freezes animation time (shimmer probe) */
  dbgS: null as number | null,
  dbgFreeze: false,
  /** the camera is still travelling far from where the scroll is (jumps, fast scrolling) */
  fast: false,
  /** the first still (hero poster) has painted: the page is usable before the live world is ready */
  posterReady: false,
  /** the wide drone-shot shadow frustum is active */
  wideShadow: false,
  night: 0,
}

const listeners = new Set<() => void>()
let version = 0
export function emit() {
  version++
  listeners.forEach((l) => l())
}
function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}
export function useStore<T>(selector: () => T): T {
  return useSyncExternalStore(subscribe, selector, selector)
}
export const useVersion = () => useSyncExternalStore(subscribe, () => version, () => version)

export function setLang(lang: Lang) {
  state.lang = lang
  document.documentElement.lang = lang
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
  try {
    localStorage.setItem('rushd-lang', lang)
  } catch {
    /* storage unavailable */
  }
  emit()
}

export function detectDevice() {
  const coarse = window.matchMedia('(pointer: coarse)').matches
  const narrow = window.innerWidth < 820
  state.mobile = narrow || (coarse && window.innerWidth < 1100)
  state.tier = state.mobile ? 0 : 2
  state.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const q = new URLSearchParams(window.location.search)
  const gl = q.has('static') ? 'none' : probeGL()
  state.fallback = gl === 'none'
  state.soft = !state.fallback && (gl === 'soft' || q.has('soft')) && !q.has('gpu')
  if (state.soft) state.tier = 0
  if (state.fallback) state.loaded = true
}

/**
 * 'none': no WebGL at all (pre-rendered stills). 'soft': WebGL runs on the CPU (WARP, SwiftShader,
 * llvmpipe, or the driver flags a major performance caveat) - the lite 3D mode. 'gpu': the full world.
 */
function probeGL(): 'none' | 'soft' | 'gpu' {
  const SOFT = /swiftshader|basic render|llvmpipe|softpipe|software|warp/i
  const renderer = (gl: WebGLRenderingContext) => {
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const r = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER))
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return r
  }
  try {
    const strict = document.createElement('canvas')
    const g1 = (strict.getContext('webgl2', { failIfMajorPerformanceCaveat: true }) ||
      strict.getContext('webgl', { failIfMajorPerformanceCaveat: true })) as WebGLRenderingContext | null
    if (g1) return SOFT.test(renderer(g1)) ? 'soft' : 'gpu'
    const plain = document.createElement('canvas')
    const g2 = (plain.getContext('webgl2') || plain.getContext('webgl')) as WebGLRenderingContext | null
    if (!g2) return 'none'
    renderer(g2)
    return 'soft'
  } catch {
    return 'none'
  }
}
