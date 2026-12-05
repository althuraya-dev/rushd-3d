import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ChapterId } from '../core/chapters'
import { CH } from '../core/chapters'
import { t, useT } from '../core/i18n'
import { state, useStore } from '../core/store'
import { useNear } from './lazy'
import { hd, mirrorBox, SHOT_H, SHOT_W } from './shots'

/**
 * Real Rushd screens, cropped to the part that matters for each chapter (a crisp, legible
 * "peek" instead of a whole dashboard shrunk into a laptop). Tap to read the full screen.
 */

/** crop of the 1280x800 desktop capture: [x0, y0, x1, y1] as fractions (RTL: content sits right of the sidebar-free area) */
const FOCUS: Record<string, [number, number, number, number]> = {
  Main: [0.415, 0.565, 0.815, 0.81],
  AccessControl: [0.28, 0.08, 0.83, 0.56],
  Messages: [0.4, 0.07, 0.83, 0.62],
  Guests: [0.36, 0.1, 0.83, 0.62],
  Bookings: [0.18, 0.23, 0.83, 0.64],
  Availability: [0.4, 0.1, 0.83, 0.58],
  Integrations: [0.18, 0.15, 0.66, 0.6],
  Tourism: [0.18, 0.15, 0.66, 0.45],
  Notifications: [0.2, 0.06, 0.7, 0.58],
  Tasks: [0.39, 0.1, 0.83, 0.62],
  Vendors: [0.38, 0.08, 0.83, 0.62],
  Marketplace: [0.3, 0.05, 0.92, 0.5],
  Finance: [0.4, 0.12, 0.83, 0.6],
  FinanceWorkspace: [0.4, 0.1, 0.83, 0.5],
  PublicSite: [0.06, 0.06, 0.95, 0.6],
  RushdAI: [0.4, 0.08, 0.83, 0.64],
  Reports: [0.36, 0.09, 0.83, 0.56],
  OperatorNetwork: [0.34, 0.06, 0.83, 0.62],
  OwnerPortal: [0.48, 0.07, 0.96, 0.6],
  Owners: [0.4, 0.06, 0.96, 0.6],
  Automation: [0.4, 0.06, 0.83, 0.6],
  Units: [0.3, 0.1, 0.83, 0.62],
  Champions: [0.02, 0.1, 0.82, 0.62],
}
/** crop of the phone capture (same convention) */
const PFOCUS: [number, number, number, number] = [0, 0.04, 1, 0.56]

export const SCREEN_NAMES: Record<string, [string, string]> = {
  Main: ['مسار اليوم · لوحة التحكم', "Today's timeline · Dashboard"],
  Bookings: ['الحجوزات', 'Bookings'],
  Availability: ['التوفر والأسعار', 'Rates & availability'],
  Finance: ['المالية', 'Finance'],
  FinanceWorkspace: ['المالية', 'Finance'],
  Owners: ['تقارير المُلّاك', 'Owner reports'],
  RushdAI: ['توصيات رشد الذكي', 'Rushd AI recommendations'],
  Reports: ['التحليلات المتقدمة', 'Advanced analytics'],
  AccessControl: ['التحكم في الوصول · أكواد الدخول', 'Access control · entry codes'],
  Messages: ['رسائل الضيوف', 'Guest messages'],
  Guests: ['العملاء', 'Guests'],
  Integrations: ['قنوات الحجز · الإعدادات', 'Booking channels · Settings'],
  Tourism: ['تكامل وزارة السياحة', 'Ministry of Tourism integration'],
  Notifications: ['الإشعارات', 'Notifications'],
  Tasks: ['لوحة الجاهزية · التنظيف', 'Readiness board · cleaning'],
  Vendors: ['الموردون', 'Vendors'],
  Marketplace: ['سوق رشد للخدمات', 'Rushd services market'],
  PublicSite: ['موقع الحجز المباشر · رشد باي', 'Direct booking site · Rushd Pay'],
  OperatorNetwork: ['شبكة المشغّلين', 'Operator network'],
  OwnerPortal: ['بوابة المالك', 'Owner portal'],
  VendorPortal: ['بوابة المورد', 'Vendor portal'],
  Automation: ['محرك الأتمتة', 'Automation engine'],
  Units: ['العقارات', 'Properties'],
  Champions: ['أبطال رشد · رابط الإحالة', 'Rushd Champions · referral link'],
}
export const screenName = (k: string) => SCREEN_NAMES[k]?.[state.lang === 'ar' ? 0 : 1] ?? k

/** screens shown per chapter (first = default) */
export const PEEKS: Partial<Record<ChapterId, string[]>> = {
  problem: ['Notifications'],
  channels: ['Integrations', 'Bookings', 'Availability'],
  access: ['AccessControl', 'Main', 'Messages'],
  unit: ['Tasks', 'Main'],
  services: ['Tasks', 'Marketplace', 'Vendors'],
  network: ['Integrations', 'Tourism', 'OperatorNetwork', 'OwnerPortal'],
  champions: ['Champions'],
}

export function Crop({ k, near, phone, box }: { k: string; near: boolean; phone: boolean; box?: [number, number, number, number] }) {
  const [ready, setReady] = useState(false)
  const [x0, y0, x1, y1] = box ?? (phone ? PFOCUS : mirrorBox(k, FOCUS[k] ?? [0, 0, 1, 1]))
  const ar = phone ? SHOT_W.p / SHOT_H.p : SHOT_W.d / SHOT_H.d
  const w = x1 - x0
  const h = y1 - y0
  // the crop box keeps the crop's own aspect; the image is scaled so the crop fills it
  return (
    <span className={`crop${ready ? ' is-ready' : ''}`} style={{ aspectRatio: `${(w * ar) / h}`, ['--ar' as string]: ((w * ar) / h).toFixed(3) }}>
      <img
        src={near ? hd(phone ? 'p' : 'd', k) : undefined}
        alt=""
        onLoad={() => setReady(true)}
        decoding="async"
        style={{ width: `${100 / w}%`, left: `${(-x0 / w) * 100}%`, top: `${(-y0 / h) * 100}%` }}
      />
    </span>
  )
}

/** A browser-framed, cropped real screen with tabs; opens the full screen in a lightbox */
export function ScreenPeek({ id, screens = PEEKS[id] ?? [], index, onIndex }: { id: ChapterId; screens?: string[]; index?: number; onIndex?: (i: number) => void }) {
  const near = useNear([id], 1)
  const active = useStore(() => state.chapter === CH[id])
  const [own, setOwn] = useState(0)
  const zoom = false
  const [paused, setPaused] = useState(false)
  const idx = index ?? own
  const setIdx = (i: number) => (onIndex ? onIndex(i) : setOwn(i))
  const phone = state.mobile
  useEffect(() => {
    if (index !== undefined || !active || paused || zoom || screens.length < 2 || state.reducedMotion) return
    const tm = window.setInterval(() => setOwn((i) => (i + 1) % screens.length), 5200)
    return () => window.clearInterval(tm)
  }, [index, active, paused, zoom, screens.length])
  if (!screens.length) return null
  const k = screens[Math.min(idx, screens.length - 1)]
  return (
    <div className="peek" onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)}>
      <div className="peek__frame">
        <span className="peek__bar" aria-hidden="true">
          <i />
          <i />
          <i />
          <span>{screenName(k)}</span>
        </span>
        <Crop key={k + phone + state.lang} k={k} near={near} phone={phone} />
      </div>
      {screens.length > 1 && index === undefined && (
        <div className="peek__tabs" role="tablist">
          {screens.map((s, i) => (
            <button key={s} type="button" role="tab" aria-selected={i === idx} className={i === idx ? 'on' : ''} onClick={() => setIdx(i)}>
              {screenName(s)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** full-size screens, with previous / next */
export function Gallery({ screens, start, onClose, app = state.mobile }: { screens: string[]; start: number; onClose: () => void; app?: boolean }) {
  const [i, setI] = useState(start)
  const n = screens.length
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft') setI((v) => (v + 1) % n)
      if (e.key === 'ArrowRight') setI((v) => (v - 1 + n) % n)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, n])
  const k = screens[i]
  return createPortal(
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={screenName(k)} onClick={onClose}>
      <figure className={`lightbox__fig${app ? ' is-app' : ''}`} onClick={(e) => e.stopPropagation()}>
        <img src={hd(app ? 'p' : 'd', k)} width={app ? SHOT_W.p : SHOT_W.d} height={app ? SHOT_H.p : SHOT_H.d} alt={`${t('product.caption')} · ${screenName(k)}`} />
        <figcaption>
          <span>{t('product.caption')}</span> {screenName(k)}
          {n > 1 && (
            <span className="lightbox__nav">
              <button type="button" onClick={() => setI((i - 1 + n) % n)} aria-label="‹">
                ‹
              </button>
              <b>
                {i + 1} / {n}
              </b>
              <button type="button" onClick={() => setI((i + 1) % n)} aria-label="›">
                ›
              </button>
            </span>
          )}
        </figcaption>
      </figure>
      <button type="button" className="lightbox__close" onClick={onClose} aria-label={t('nav.close')}>
        <span />
        <span />
      </button>
    </div>,
    document.body,
  )
}

/** The whole offer at once: six core services, each with its real screen */
const SERVICES: { icon: string; screen: string }[] = [
  { icon: 'M3 6h18M3 12h18M3 18h12', screen: 'Bookings' },
  { icon: 'M7 11V7a5 5 0 0110 0v4M5 11h14v10H5zM12 15v2', screen: 'Main' },
  { icon: 'M4 20l6-6M14 4l6 6-8 8-6-6zM3 21h4', screen: 'Tasks' },
  { icon: 'M3 7h18v12H3zM3 11h18M7 15h4', screen: 'Finance' },
  { icon: 'M4 21V9l8-5 8 5v12M9 21v-6h6v6', screen: 'Tourism' },
  { icon: 'M4 19V10M10 19V5M16 19v-7M21 19H3', screen: 'RushdAI' },
]

export function ServiceTiles() {
  const tr = useT()
  const [idx, setIdx] = useState(0)
  const active = useStore(() => state.chapter === CH.core)
  const [touched, setTouched] = useState(false)
  useEffect(() => {
    if (!active || touched || state.reducedMotion) return
    const tm = window.setInterval(() => setIdx((i) => (i + 1) % SERVICES.length), 3600)
    return () => window.clearInterval(tm)
  }, [active, touched])
  const pick = (i: number) => {
    setTouched(true)
    setIdx(i)
  }
  return (
    <div className="svc">
      <ul className="svc__grid" role="tablist" aria-label={tr('svc.title')}>
        {SERVICES.map((s, i) => (
          <li key={s.screen}>
            <button type="button" role="tab" aria-selected={i === idx} className={`svc__tile${i === idx ? ' on' : ''}`} onClick={() => pick(i)} onPointerEnter={() => !state.mobile && pick(i)}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={s.icon} />
              </svg>
              <strong>{tr(`svc.${i + 1}.t`)}</strong>
              <span>{tr(`svc.${i + 1}.d`)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
