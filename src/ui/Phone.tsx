import { useEffect, useRef, useState } from 'react'
import { CH } from '../core/chapters'
import { arDigits } from '../core/math'
import { useT } from '../core/i18n'
import { state, useStore } from '../core/store'
import { useNear } from './lazy'
import { hd } from './shots'

/**
 * "Your units, wherever you are": a real hand holding a phone rises into the night shot, the real
 * Rushd app on its screen (Main -> Approvals -> Finance as the chapter scrolls). The hand photo's
 * white screen is replaced by the app capture inside the phone's own rounded screen, with an iOS
 * status bar, a home indicator and a soft glass reflection; the hand is warmed to the night light
 * and the 3D world behind it is defocused.
 *
 * The copy sits on the right in both languages, so the hand always enters from the bottom-left:
 * Arabic shows the woman's hand (abaya sleeve), English the man's (thobe sleeve, photo mirrored so the
 * sleeve leaves the frame on the left; the screen is composited after the mirror, so the UI reads true).
 */

type Corners = { tl: [number, number]; tr: [number, number]; br: [number, number]; bl: [number, number] }
/** screen corners in the hand photos (uv of the rounded-rect bounding box, from public/hands/*.json) */
const HANDS: Record<'man' | 'woman', Corners> = {
  man: { tl: [0.374, 0.1773], tr: [0.6198, 0.1766], br: [0.6198, 0.6148], bl: [0.376, 0.6156] },
  woman: { tl: [0.3719, 0.1523], tr: [0.6281, 0.1523], br: [0.626, 0.5977], bl: [0.375, 0.5984] },
}
export const PHONE_SCREENS = ['Main', 'Automation', 'Finance'] as const
/** English: the app is Arabic-only, so the phone shows the screens that read through numbers and charts */
export const PHONE_SCREENS_EN = ['Main', 'Automation', 'Finance'] as const

/** services: the task arrives (Tasks), the vendor market, then the vendor list */
const serviceAt = (l: number) => (l < 0.5 ? 0 : l < 0.72 ? 1 : 2)
export const SERVICE_SCREENS = ['Tasks', 'Marketplace', 'Vendors'] as const

/** which app screen shows at local chapter progress l */
const screenAt = (l: number) => (l < 0.42 ? 0 : l < 0.68 ? 1 : 2)

export function usePhoneStep(chapter: 'mobile' | 'services' = 'mobile') {
  const [i, setI] = useState(0)
  useEffect(() => {
    let raf = 0
    let last = -1
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const n = chapter === 'services' ? serviceAt(state.s - CH.services) : screenAt(state.s - CH.mobile)
      if (n !== last) {
        last = n
        setI(n)
      }
    }
    loop()
    return () => cancelAnimationFrame(raf)
  }, [])
  return i
}

export function PhoneMoment({ chapter = 'mobile' }: { chapter?: 'mobile' | 'services' }) {
  const lang = useStore(() => state.lang)
  const near = useNear([chapter], 1)
  const step = usePhoneStep(chapter)
  const who = lang === 'ar' ? 'woman' : 'man'
  const h = HANDS[who]
  const flip = who === 'man'
  const fx = (p: [number, number]): [number, number] => (flip ? [1 - p[0], p[1]] : p)
  const c: Corners = flip ? { tl: fx(h.tr), tr: fx(h.tl), br: fx(h.bl), bl: fx(h.br) } : h
  const ref = useRef<HTMLDivElement>(null)
  // gentle pointer parallax (the hand is nearer than the tower, so it moves more)
  useEffect(() => {
    let raf = 0
    let x = 0
    let y = 0
    const loop = () => {
      raf = requestAnimationFrame(loop)
      x += (state.pointer.x - x) * 0.05
      y += (state.pointer.y - y) * 0.05
      ref.current?.style.setProperty('--px', `${(x * 10).toFixed(2)}px`)
      ref.current?.style.setProperty('--py', `${(-y * 6).toFixed(2)}px`)
    }
    if (!state.mobile && !state.reducedMotion) loop()
    return () => cancelAnimationFrame(raf)
  }, [])
  const box = {
    left: `${c.tl[0] * 100}%`,
    top: `${((c.tl[1] + c.tr[1]) / 2) * 100}%`,
    width: `${((c.tr[0] + c.br[0]) / 2 - (c.tl[0] + c.bl[0]) / 2) * 100}%`,
    height: `${((c.bl[1] + c.br[1]) / 2 - (c.tl[1] + c.tr[1]) / 2) * 100}%`,
  }
  const time = '2:14'
  return (
    <div className={`hand hand--${who} hand--${chapter}`} ref={ref} aria-hidden="true">
      <div className="hand__dof" />
      <div className="hand__rig">
        <div className="hand__float">
          <img className={`hand__img${flip ? ' is-flip' : ''}`} src={near ? `/hands/hand-${who}.png` : undefined} alt="" width={960} height={1280} decoding="async" />
          <div className="hand__screen" style={box}>
            <span className="hand__status" dir="ltr">
              <b>{time}</b>
              <i className="hand__island" />
              <span className="hand__sys">
                <svg viewBox="0 0 18 12" width="15" height="10">
                  <path d="M1 11h2V8H1zM5 11h2V6H5zM9 11h2V4H9zM13 11h2V1h-2z" fill="currentColor" />
                </svg>
                <svg viewBox="0 0 26 12" width="21" height="10">
                  <rect x="0.6" y="0.6" width="21" height="10.8" rx="3" fill="none" stroke="currentColor" strokeOpacity="0.45" />
                  <rect x="2.2" y="2.2" width="15" height="7.6" rx="1.6" fill="currentColor" />
                  <path d="M23.3 4v4" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              </span>
            </span>
            {(chapter === 'services' ? SERVICE_SCREENS : lang === 'ar' ? PHONE_SCREENS : PHONE_SCREENS_EN).map((k, i) => (
              <img key={k} className={`hand__app${i === step ? ' on' : ''}`} src={near ? hd('p', k) : undefined} alt="" decoding="async" width={1170} height={2532} />
            ))}
            <i className="hand__home" />
            <i className="hand__glass" />
          </div>
          <div className="hand__glow" />
        </div>
      </div>
    </div>
  )
}

/** the three app screens as a quiet step indicator in the copy */
export function PhoneSteps({ chapter = 'mobile' }: { chapter?: 'mobile' | 'services' }) {
  const t = useT()
  const step = usePhoneStep(chapter)
  return (
    <ol className="phsteps">
      {[1, 2, 3].map((n, i) => (
        <li key={n} className={i === step ? 'on' : i < step ? 'done' : ''}>
          <span className="phsteps__n">{state.lang === 'ar' ? arDigits(n) : n}</span>
          {t(`${chapter === 'services' ? 'svcph' : 'mob'}.s${n}`)}
        </li>
      ))}
    </ol>
  )
}
