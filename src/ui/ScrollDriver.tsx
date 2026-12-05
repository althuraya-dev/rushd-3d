import { useEffect } from 'react'
import { CHAPTERS, type ChapterId } from '../core/chapters'
import { smoothstep } from '../core/math'
import { emit, state } from '../core/store'
import { landing, PANEL_WINDOWS } from './panels'

let tops: number[] = []
let heights: number[] = []

function measure() {
  tops = []
  heights = []
  CHAPTERS.forEach((c) => {
    const el = document.getElementById(c.id)
    if (!el) return
    const r = el.getBoundingClientRect()
    tops.push(r.top + window.scrollY)
    heights.push(r.height)
  })
}

function scrollToS() {
  const y = window.scrollY
  const n = tops.length
  if (!n) return 0
  for (let i = n - 1; i >= 0; i--) {
    if (y >= tops[i]) {
      // the last chapter ends when the page cannot scroll further
      const len = i === n - 1 ? Math.max(1, heights[i] - window.innerHeight) : heights[i]
      return i + Math.min(1, (y - tops[i]) / len)
    }
  }
  return 0
}

export function scrollToChapter(id: ChapterId, at = landing(id)) {
  const i = CHAPTERS.findIndex((c) => c.id === id)
  if (i < 0) return
  if (!tops.length) measure()
  const len = i === CHAPTERS.length - 1 ? Math.max(1, heights[i] - window.innerHeight) : heights[i]
  window.scrollTo({ top: tops[i] + len * at, behavior: state.reducedMotion ? 'auto' : 'smooth' })
}

/** panel visibility for chapter i at damped position s */
export function panelVis(i: number, s: number) {
  const id = CHAPTERS[i].id
  const [a, b, c, d] = PANEL_WINDOWS[id]
  const l = s - i
  return smoothstep(a, b, l) * (1 - smoothstep(c, d, l))
}

/**
 * Keeps every chapter's copy inside the space below the nav: when a panel would overflow the viewport
 * (short laptop screens, long translations) it drops its optional parts in steps:
 * 'is-tight' hides the screen peek, 'is-tighter' also folds the lede.
 */
function fitPanel(p: HTMLElement) {
  const inner = p.querySelector<HTMLElement>('.panel__inner')
  if (!inner) return
  const nav = document.querySelector('.nav')?.getBoundingClientRect().bottom ?? 76
  const reserve = parseFloat(getComputedStyle(p).getPropertyValue('--reserve-b')) || 0
  const avail = window.innerHeight - nav - reserve - (state.mobile ? 30 : 28)
  p.classList.remove('is-tight', 'is-tighter', 'is-tightest')
  if (inner.offsetHeight <= avail) return
  p.classList.add('is-tight')
  if (inner.offsetHeight <= avail) return
  p.classList.add('is-tighter')
  if (inner.offsetHeight <= avail) return
  // last resort (very short windows): the screen mockup goes too
  p.classList.add('is-tightest')
}
function fitAll() {
  document.querySelectorAll<HTMLElement>('[data-panel]').forEach(fitPanel)
}

/** Maps native scroll to the chapter position and drives the DOM overlays each frame */
export function ScrollDriver() {
  useEffect(() => {
    measure()
    const onScroll = () => {
      state.scrollS = scrollToS()
    }
    const onResize = () => {
      measure()
      onScroll()
      fitAll()
    }
    // fonts, language switches and lazily loaded images change the copy height: re-fit the live panels now and then
    const fitTimer = window.setInterval(() => {
      document.querySelectorAll<HTMLElement>('[data-panel]').forEach((p) => {
        if (Number(p.dataset.v ?? 0) > 0) fitPanel(p)
      })
    }, 900)
    document.fonts?.ready.then(fitAll)
    const onPointer = (e: PointerEvent) => {
      state.pointer.x = (e.clientX / window.innerWidth) * 2 - 1
      state.pointer.y = -((e.clientY / window.innerHeight) * 2 - 1)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize)
    window.addEventListener('pointermove', onPointer, { passive: true })
    onResize()
    // first visit: start at the top so the hero composition is seen
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual'

    let raf = 0
    const panels = Array.from(document.querySelectorAll<HTMLElement>('[data-panel]'))
    const fills = Array.from(document.querySelectorAll<HTMLElement>('[data-progress-fill]'))
    const root = document.documentElement
    const loop = () => {
      raf = requestAnimationFrame(loop)
      // without the live world there is no camera rig to ease s toward the scroll position
      if (state.fallback || !state.loaded) state.s += (state.scrollS - state.s) * 0.12
      const s = state.s
      panels.forEach((p) => {
        const i = Number(p.dataset.panel)
        const v = panelVis(i, s)
        if (Math.abs(Number(p.dataset.v ?? -1) - v) < 0.002) return
        p.dataset.v = v.toFixed(3)
        p.style.setProperty('--vis', v.toFixed(3))
        p.style.visibility = v < 0.01 ? 'hidden' : 'visible'
        p.classList.toggle('is-active', v > 0.5)
      })
      fills.forEach((f) => {
        const i = Number(f.dataset.progressFill)
        const l = Math.min(1, Math.max(0, s - i))
        f.style.transform = `scaleY(${l.toFixed(3)})`
      })
      const ch = Math.min(CHAPTERS.length - 1, Math.max(0, Math.floor(s + 0.02)))
      if (ch !== state.chapter) {
        state.chapter = ch
        root.dataset.theme = CHAPTERS[ch].theme
        emit()
      }
    }
    root.dataset.theme = CHAPTERS[0].theme
    loop()
    return () => {
      cancelAnimationFrame(raf)
      window.clearInterval(fitTimer)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('pointermove', onPointer)
    }
  }, [])
  return null
}
