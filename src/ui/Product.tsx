import { useEffect, useState } from 'react'
import type { ChapterId } from '../core/chapters'
import { CH } from '../core/chapters'
import { t } from '../core/i18n'
import { state, useStore } from '../core/store'
import { useNear } from './lazy'
import { Crop } from './Screens'
import { mirrorBox, SHOT_H, SHOT_W, shotSet } from './shots'

/** Real Rushd product screens (captured from the product prototype) shown per chapter */
export const PRODUCT_SCREENS: Partial<Record<ChapterId, string[]>> = {
  money: ['Finance', 'PublicSite', 'Owners'],
  analytics: ['RushdAI', 'Reports'],
}

const NAMES: Record<string, [string, string]> = {
  Main: ['لوحة التحكم', 'Dashboard'],
  Bookings: ['الحجوزات', 'Bookings'],
  Availability: ['التوفر والأسعار', 'Rates & availability'],
  Finance: ['المالية', 'Finance'],
  Owners: ['تقارير المُلّاك', 'Owner reports'],
  RushdAI: ['رشد الذكي', 'Rushd AI'],
  Reports: ['التقارير', 'Reports'],
  PublicSite: ['موقع الحجز المباشر', 'Direct booking site'],
}
/** the detail the magnifier settles on, per screen (fractions of the 1440x900 layout) */
const LOUPE: Record<string, [number, number, number, number]> = {
  Finance: [0.6, 0.23, 0.845, 0.385],
  PublicSite: [0.655, 0.29, 0.915, 0.585],
  Owners: [0.6, 0.62, 0.845, 0.88],
  RushdAI: [0.6, 0.415, 0.845, 0.6],
  Reports: [0.6, 0.165, 0.845, 0.56],
}

const name = (k: string) => NAMES[k]?.[state.lang === 'ar' ? 0 : 1] ?? k

type Mode = 'laptop' | 'app'
let sharedMode: Mode = 'laptop'

/**
 * A crisp HTML moment of the real product: an aluminium laptop with the app beside it,
 * the screens swapping per chapter. Tap a device to read it full size.
 */
export function ProductShowcase({ id }: { id: ChapterId }) {
  const screens = PRODUCT_SCREENS[id] ?? []
  const near = useNear([id], 1)
  const active = useStore(() => state.chapter === CH[id])
  useStore(() => state.lang)
  const [mode, setMode] = useState<Mode>(sharedMode)
  const [idx, setIdx] = useState(0)
  const zoom = false
  const [paused, setPaused] = useState(false)
  const app = mode === 'app' || state.mobile

  // gentle auto-advance while the chapter is on screen
  useEffect(() => {
    if (!active || paused || zoom || screens.length < 2 || state.reducedMotion) return
    const tm = window.setInterval(() => setIdx((i) => (i + 1) % screens.length), 4200)
    return () => window.clearInterval(tm)
  }, [active, paused, zoom, screens.length])

  const choose = (m: Mode) => {
    sharedMode = m
    setMode(m)
  }
  const key = screens[idx] ?? screens[0]
  const src = (k: string, kind: 'd' | 'p') => (near ? shotSet(kind, k) : undefined)
  const box = LOUPE[key] ? mirrorBox(key, LOUPE[key]) : undefined
  // the next screen is fetched while the current one is shown
  const nextKey = screens[(idx + 1) % screens.length]

  return (
    <div className={`product${app ? ' is-app' : ''}`} onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)}>
      <div className="product__stage">
        {!state.mobile && (
          <span className="mac" aria-hidden={app}>
            <span className="mac__lid">
              <span className="mac__cam" />
              <span className="mac__screen">
                {screens.map((k) => (
                  <img key={k} srcSet={k === key || k === nextKey ? src(k, 'd') : undefined} sizes="(max-width: 820px) 1px, 520px" alt="" className={k === key ? 'on' : ''} decoding="async" width={SHOT_W.d} height={SHOT_H.d} />
                ))}
                {box && !app && (
                  <span
                    key={'hl' + key}
                    className="loupe__hl"
                    style={{ left: `${box[0] * 100}%`, top: `${box[1] * 100}%`, width: `${(box[2] - box[0]) * 100}%`, height: `${(box[3] - box[1]) * 100}%` }}
                  />
                )}
                <span className="mac__glare" />
              </span>
            </span>
            <span className="mac__base">
              <span className="mac__notch" />
            </span>
          </span>
        )}
        <span className="iphone" aria-hidden={!app && state.mobile}>
          <span className="iphone__screen">
            {screens.map((k) => (
              <img key={k} srcSet={k === key || k === nextKey ? src(k, 'p') : undefined} sizes="(max-width: 820px) 220px, 240px" alt="" className={k === key ? 'on' : ''} decoding="async" width={SHOT_W.p} height={SHOT_H.p} />
            ))}
            <span className="iphone__island" />
            <span className="mac__glare" />
          </span>
        </span>
        {box && !app && !state.mobile && (
          <span
            key={'lp' + key}
            className="loupe"
            aria-hidden="true"
            style={{ ['--cx' as string]: `${13.8 + 80.5 * ((box[0] + box[2]) / 2)}%`, ['--cy' as string]: `${2.8 + 80.5 * ((box[1] + box[3]) / 2)}%` }}
          >
            <Crop k={key} near={near} phone={false} box={box} />
          </span>
        )}
      </div>
      <div className="product__bar">
        {!state.mobile && (
          <div className="seg" role="radiogroup" aria-label={t('product.view')}>
            <button type="button" role="radio" aria-checked={!app} className={!app ? 'on' : ''} onClick={() => choose('laptop')}>
              {t('product.laptop')}
            </button>
            <button type="button" role="radio" aria-checked={app} className={app ? 'on' : ''} onClick={() => choose('app')}>
              {t('product.app')}
            </button>
          </div>
        )}
        <div className="product__tabs" role="tablist">
          {screens.map((k, i) => (
            <button key={k} type="button" role="tab" aria-selected={i === idx} className={i === idx ? 'on' : ''} onClick={() => setIdx(i)}>
              {name(k)}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
