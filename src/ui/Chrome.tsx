import gsap from 'gsap'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CHAPTERS, NAV } from '../core/chapters'
import { LINKS, t, useT } from '../core/i18n'
import { setLang, state, useStore } from '../core/store'
import { scrollToChapter } from './ScrollDriver'
import { onTextureProgress } from '../three/textureFiles'

export function Nav() {
  const tr = useT()
  const chapter = useStore(() => state.chapter)
  const [open, setOpen] = useState(false)
  const activeNav = [...NAV].reverse().find((n) => CHAPTERS.findIndex((c) => c.id === n.chapter) <= chapter)?.chapter
  const go = (id: (typeof NAV)[number]['chapter'] | 'hero') => {
    setOpen(false)
    scrollToChapter(id, id === 'hero' ? 0 : undefined)
  }
  return (
    <header className={`nav${open ? ' is-open' : ''}`}>
      <div className="nav__bar">
        <button type="button" className="nav__brand" onClick={() => go('hero')} aria-label="Rushd">
          <img src="/rushd-logo.svg" alt="رشد Rushd" width={112} height={44} />
        </button>
        <nav className="nav__links" aria-label="primary">
          {NAV.map((n) => (
            <button key={n.key} type="button" className={`nav__link${activeNav === n.chapter ? ' is-active' : ''}`} onClick={() => go(n.chapter)}>
              {tr(n.key)}
            </button>
          ))}
        </nav>
        <div className="nav__end">
          <button type="button" className="nav__lang" onClick={() => setLang(state.lang === 'ar' ? 'en' : 'ar')} aria-label={tr('lang.switchLabel')}>
            {tr('lang.switch')}
          </button>
          <a className="btn btn--primary btn--sm" href={LINKS.trial} target="_blank" rel="noreferrer">
            {tr('nav.start')}
          </a>
          <button type="button" className="nav__menu" aria-expanded={open} onClick={() => setOpen(!open)} aria-label={tr(open ? 'nav.close' : 'nav.menu')}>
            <span />
            <span />
          </button>
        </div>
      </div>
      <div className="nav__sheet" aria-hidden={!open}>
        {NAV.map((n) => (
          <button key={n.key} type="button" onClick={() => go(n.chapter)}>
            {tr(n.key)}
          </button>
        ))}
      </div>
    </header>
  )
}

/** Subtle journey progress: one bar per chapter, the active one in Rushd orange */
export function Progress() {
  const chapter = useStore(() => state.chapter)
  useStore(() => state.lang)
  const names: Record<string, string> = {
    hero: state.lang === 'ar' ? 'المبنى' : 'The building',
    problem: t('progress.problem'),
    audience: t('aud.eyebrow'),
    champions: t('champ.eyebrow'),
    channels: t('channels.eyebrow'),
    access: t('access.eyebrow'),
    unit: t('unit.eyebrow'),
    night: state.lang === 'ar' ? 'الليل' : 'Night',
    mobile: t('mob.eyebrow'),
    core: t('core.eyebrow'),
    money: t('money.eyebrow'),
    services: t('services.eyebrow'),
    network: t('network.eyebrow'),
    analytics: t('analytics.eyebrow'),
    faq: t('faq.eyebrow'),
    final: state.lang === 'ar' ? 'السطح' : 'Rooftop',
  }
  return (
    <nav className="progress" aria-label="journey">
      {CHAPTERS.map((c, i) => (
        <button key={c.id} type="button" className={`progress__item${i === chapter ? ' is-active' : ''}${i < chapter ? ' is-past' : ''}`} onClick={() => scrollToChapter(c.id, c.id === 'hero' ? 0 : undefined)} aria-label={names[c.id]}>
          <span className="progress__track">
            <span className="progress__fill" data-progress-fill={i} />
          </span>
          <span className="progress__name">{names[c.id]}</span>
        </button>
      ))}
    </nav>
  )
}

export function Loader() {
  const [progress, setProgress] = useState(0)
  useEffect(() => {
    const off = onTextureProgress((p) => setProgress((v) => Math.max(v, p * 80)))
    return () => {
      off()
    }
  }, [])
  const loaded = useStore(() => state.loaded || (state.posterReady && !/[?&]noposter/.test(location.search)))
  const tr = useT()
  const ref = useRef<HTMLDivElement>(null)
  const [gone, setGone] = useState(false)
  useEffect(() => {
    if (!loaded || !ref.current) return
    // a compositor-driven fade (not tied to rAF, which the first world frames can starve)
    const el = ref.current
    el.style.transition = 'opacity 0.32s ease-out'
    el.style.opacity = '0'
    el.style.pointerEvents = 'none'
    const tm = window.setTimeout(() => setGone(true), 340)
    return () => window.clearTimeout(tm)
  }, [loaded])
  if (gone) return null
  return (
    <div className="loader" ref={ref} role="status" aria-live="polite">
      <img src="/rushd-logo.svg" alt="" width={168} height={66} />
      <div className="loader__bar">
        <span style={{ transform: `scaleX(${Math.max(0.04, progress / 100)})` }} />
      </div>
      <p>{tr('loader.text')}</p>
    </div>
  )
}

/** Intro choreography once the world is ready */
export function useIntro() {
  const loaded = useStore(() => state.loaded || (state.posterReady && !/[?&]noposter/.test(location.search)))
  useLayoutEffect(() => {
    if (!loaded) return
    const ctx = gsap.context(() => {
      gsap.from('[data-panel="0"] .panel__inner > *', { y: 26, opacity: 0, duration: 1.2, ease: 'power3.out', stagger: 0.09, delay: 0.5 })
      gsap.from('.nav__bar > *', { y: -14, opacity: 0, duration: 1, ease: 'power3.out', stagger: 0.08, delay: 0.3 })
      gsap.from('.progress__item', { opacity: 0, x: -10, duration: 0.8, stagger: 0.04, delay: 0.9 })
    })
    return () => ctx.revert()
  }, [loaded])
}
