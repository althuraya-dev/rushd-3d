import { lazy, Suspense, useEffect, useState } from 'react'
import { detectDevice, setLang, state, useStore, type Lang } from './core/store'
import { Loader, Nav, Progress, useIntro } from './ui/Chrome'
import { Poster } from './ui/Poster'
import { startTextureFetch } from './three/textureFiles'
import { ScrollDriver } from './ui/ScrollDriver'
import { Panels, ScrollSpacers } from './ui/Sections'

/** `?noposter`: the round-10 start (loader until the live world is ready), for the load A/B */
const NOPOSTER = /[?&]noposter/.test(window.location.search)
const loadExperience = () => import('./three/Experience')
const LabelLayer = lazy(() => import('./ui/LabelLayer'))
const Experience = lazy(() => loadExperience().then((m) => ({ default: m.Experience })))

function init() {
  detectDevice()
  let lang: Lang = 'ar'
  try {
    const saved = localStorage.getItem('rushd-lang')
    if (saved === 'en' || saved === 'ar') lang = saved
  } catch {
    /* storage unavailable */
  }
  const q = new URLSearchParams(window.location.search).get('lang')
  if (q === 'en' || q === 'ar') lang = q
  setLang(lang)
  window.scrollTo(0, 0)
  if (!state.fallback) {
    // start the 3D chunk and the texture downloads in parallel, before React renders
    if (NOPOSTER) {
      startTextureFetch()
      void loadExperience()
    }
  }
  return true
}

/** the 3D chunk (three.js, ~0.8 MB to parse) starts once the hero still has painted - parsing it first
 *  held the first paint back by seconds on slow CPUs. Textures are already downloading in parallel. */
function useAfterFirstPaint() {
  const ready = useStore(() => state.posterReady)
  const [go, setGo] = useState(NOPOSTER)
  useEffect(() => {
    if (go) return
    if (ready) {
      // textures (decoded off-thread) and the 3D chunk start once the still and the copy are on screen
      const r = requestAnimationFrame(() =>
        setTimeout(() => {
          startTextureFetch()
          setGo(true)
        }, 0),
      )
      return () => cancelAnimationFrame(r)
    }
    const t = window.setTimeout(() => {
      startTextureFetch()
      setGo(true)
    }, 1500)
    return () => window.clearTimeout(t)
  }, [ready, go])
  return go
}

/** true a moment after the live world is ready (the poster stays during the cross-fade) */
function useLoadedLatch() {
  const loaded = useStore(() => state.loaded)
  const [gone, setGone] = useState(false)
  useEffect(() => {
    if (!loaded) return
    const t = window.setTimeout(() => setGone(true), 1200)
    return () => window.clearTimeout(t)
  }, [loaded])
  return gone
}

export default function App() {
  useState(init)
  useIntro()
  const loaded = useLoadedLatch()
  const go = useAfterFirstPaint()
  // the static boot still in index.html stays until React's own still (and copy) has painted over it
  const posterReady = useStore(() => state.posterReady)
  useEffect(() => {
    if (NOPOSTER || state.fallback || posterReady) document.getElementById('boot')?.remove()
  }, [posterReady])
  return (
    <div className={`app${state.mobile ? ' is-mobile' : ''}`}>
      <div className="stage">
        {/* first paint: the pre-rendered still of the same world (with the copy) while the live 3D compiles
            behind it; it cross-fades away once the world has drawn its first frames */}
        {(state.fallback || (!loaded && !NOPOSTER)) && <Poster live={!state.fallback} />}
        {!state.fallback && go && (
          <Suspense fallback={null}>
            <Experience />
          </Suspense>
        )}
      </div>
      {!state.fallback && go && (
        <Suspense fallback={null}>
          <LabelLayer />
        </Suspense>
      )}
      <Panels />
      <Progress />
      <Nav />
      <ScrollSpacers />
      {(NOPOSTER || state.fallback) && <Loader />}
      <ScrollDriver />
    </div>
  )
}
