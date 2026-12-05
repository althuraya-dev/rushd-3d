import { t } from '../core/i18n'
import { state } from '../core/store'
import { FONT_AR, FONT_LA, makeScreen, roundRect } from './canvasTex'

/** All in-world screens are canvas textures redrawn on state change (language, step). */

const isAr = () => state.lang === 'ar'
const font = (w: number, px: number) => `${w} ${px}px ${isAr() ? FONT_AR : FONT_LA}`

function setDir(ctx: CanvasRenderingContext2D) {
  ctx.direction = isAr() ? 'rtl' : 'ltr'
  ctx.textAlign = isAr() ? 'right' : 'left'
}

let fontsReady = false
export function whenFontsReady(cb: () => void) {
  if (fontsReady) return cb()
  if (!('fonts' in document)) return cb()
  Promise.all([document.fonts.load('800 40px Tajawal'), document.fonts.load('500 40px Tajawal'), document.fonts.load('600 40px "Albert Sans"')])
    .catch(() => undefined)
    .then(() => {
      fontsReady = true
      cb()
    })
}

// ------------------------------------------------------------ TV welcome screen
export function tvScreen() {
  const s = makeScreen(1024, 576)
  const draw = () => {
    const { ctx, canvas } = s
    const W = canvas.width
    const H = canvas.height
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, '#221c17')
    g.addColorStop(1, '#3a2c20')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    // warm vignette
    const r = ctx.createRadialGradient(W * 0.7, H * 0.4, 20, W * 0.7, H * 0.4, W * 0.8)
    r.addColorStop(0, 'rgba(248,116,27,0.18)')
    r.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = r
    ctx.fillRect(0, 0, W, H)
    setDir(ctx)
    const x = isAr() ? W - 80 : 80
    ctx.fillStyle = '#F8741B'
    ctx.fillRect(isAr() ? W - 80 - 64 : 80, 150, 64, 5)
    ctx.fillStyle = '#FAF8F5'
    ctx.font = font(800, 86)
    ctx.fillText(t('scr.welcome'), x, 260)
    ctx.font = font(500, 38)
    ctx.fillStyle = 'rgba(250,248,245,0.82)'
    ctx.fillText(t('scr.welcomeSub'), x, 330)
    ctx.font = font(500, 30)
    ctx.fillStyle = 'rgba(250,248,245,0.55)'
    ctx.fillText(t('scr.checkout'), x, 470)
    ctx.textAlign = isAr() ? 'left' : 'right'
    ctx.font = `700 30px ${FONT_AR}`
    ctx.fillStyle = 'rgba(250,248,245,0.6)'
    ctx.fillText(isAr() ? 'رشد' : 'Rushd', isAr() ? 80 : W - 80, 90)
    s.tex.needsUpdate = true
  }
  return { ...s, draw }
}

// ------------------------------------------------------------ smart lock display
export type LockState = 'off' | 'code' | 'open' | 'expired'
export function lockScreen() {
  const s = makeScreen(200, 400)
  let current: LockState | null = null
  const draw = (st: LockState, force = false) => {
    if (st === current && !force) return
    current = st
    const { ctx } = s
    ctx.fillStyle = '#0d0d0e'
    ctx.fillRect(0, 0, 200, 400)
    ctx.textAlign = 'center'
    ctx.direction = 'ltr'
    if (st === 'off') {
      ctx.fillStyle = 'rgba(255,255,255,0.12)'
      for (let i = 0; i < 12; i++) {
        const cx = 50 + (i % 3) * 50
        const cy = 150 + Math.floor(i / 3) * 52
        ctx.beginPath()
        ctx.arc(cx, cy, 12, 0, Math.PI * 2)
        ctx.fill()
      }
    } else if (st === 'code') {
      ctx.fillStyle = '#F8741B'
      ctx.font = `700 22px ${FONT_LA}`
      ctx.fillText('TTLock', 100, 60)
      ctx.fillStyle = '#ffffff'
      ctx.font = `600 58px ${FONT_LA}`
      ctx.fillText('4826', 100, 140)
      ctx.fillStyle = 'rgba(255,255,255,0.55)'
      for (let i = 0; i < 12; i++) {
        const cx = 50 + (i % 3) * 50
        const cy = 200 + Math.floor(i / 3) * 50
        ctx.beginPath()
        ctx.arc(cx, cy, 11, 0, Math.PI * 2)
        ctx.fill()
      }
    } else if (st === 'open') {
      ctx.strokeStyle = '#5fd38d'
      ctx.lineWidth = 10
      ctx.beginPath()
      ctx.arc(100, 190, 62, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(70, 192)
      ctx.lineTo(92, 216)
      ctx.lineTo(134, 166)
      ctx.stroke()
    } else {
      ctx.strokeStyle = '#e2533b'
      ctx.lineWidth = 9
      roundRect(ctx, 64, 180, 72, 60, 10)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(100, 180, 24, Math.PI, 0)
      ctx.stroke()
      ctx.fillStyle = 'rgba(226,83,59,0.9)'
      ctx.font = `600 22px ${FONT_LA}`
      ctx.fillText('EXPIRED', 100, 300)
    }
    s.tex.needsUpdate = true
  }
  return { ...s, draw }
}

// ------------------------------------------------------------ laptop: money flow
export function laptopScreen() {
  const s = makeScreen(1024, 640)
  let cur = -1
  const draw = (step: number, force = false) => {
    if (step === cur && !force) return
    cur = step
    const { ctx } = s
    const W = 1024
    ctx.fillStyle = '#FAF8F5'
    ctx.fillRect(0, 0, W, 640)
    ctx.fillStyle = '#171412'
    ctx.fillRect(0, 0, W, 64)
    setDir(ctx)
    ctx.fillStyle = '#FAF8F5'
    ctx.font = font(700, 26)
    ctx.fillText(isAr() ? 'رشد · المالية' : 'Rushd · Finance', isAr() ? W - 40 : 40, 42)
    const labels = t('scr.flow').split(',')
    const n = labels.length
    const y = 230
    const xs = labels.map((_, i) => {
      const k = isAr() ? n - 1 - i : i
      return 120 + (k * (W - 240)) / (n - 1)
    })
    // connector
    ctx.strokeStyle = '#e4ddd4'
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.moveTo(xs[0], y)
    ctx.lineTo(xs[n - 1], y)
    ctx.stroke()
    ctx.strokeStyle = '#F8741B'
    ctx.beginPath()
    ctx.moveTo(xs[0], y)
    ctx.lineTo(xs[Math.min(step, n - 1)], y)
    ctx.stroke()
    labels.forEach((l, i) => {
      const on = i <= step
      ctx.fillStyle = on ? '#F8741B' : '#FAF8F5'
      ctx.strokeStyle = on ? '#F8741B' : '#cfc6bb'
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.arc(xs[i], y, 20, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.textAlign = 'center'
      ctx.fillStyle = on ? '#171412' : '#7A706C'
      ctx.font = font(on ? 700 : 500, 26)
      ctx.fillText(l, xs[i], y + 66)
    })
    // detail card
    setDir(ctx)
    const x = isAr() ? W - 80 : 80
    ctx.fillStyle = '#5D5551'
    ctx.font = font(500, 26)
    ctx.fillText(isAr() ? 'وحدة ١٢ · هذا الشهر' : 'Unit 12 · this month', x, 420)
    ctx.fillStyle = '#171412'
    ctx.font = `700 64px ${isAr() ? FONT_AR : FONT_LA}`
    ctx.fillText(isAr() ? '١٨٬٤٢٠ ر.س' : 'SAR 18,420', x, 495)
    ctx.fillStyle = '#D1560A'
    ctx.font = font(600, 26)
    ctx.fillText(isAr() ? 'صافي الربح ٦٨٪' : 'Net margin 68%', x, 545)
    // bars
    for (let i = 0; i < 12; i++) {
      const h = 30 + Math.abs(Math.sin(i * 1.7)) * 90 + i * 4
      const bx = isAr() ? 90 + i * 30 : W - 90 - (12 - i) * 30
      ctx.fillStyle = i === 11 ? '#F8741B' : '#e8e0d6'
      ctx.fillRect(bx, 580 - h, 18, h)
    }
    s.tex.needsUpdate = true
  }
  return { ...s, draw }
}

// ------------------------------------------------------------ phone: Rushd Pay
export function phoneScreen() {
  const s = makeScreen(360, 720)
  const draw = () => {
    const { ctx } = s
    ctx.fillStyle = '#FAF8F5'
    ctx.fillRect(0, 0, 360, 720)
    ctx.textAlign = 'center'
    ctx.direction = isAr() ? 'rtl' : 'ltr'
    ctx.fillStyle = '#171412'
    ctx.font = font(700, 26)
    ctx.fillText(isAr() ? 'رشد باي' : 'Rushd Pay', 180, 80)
    ctx.fillStyle = '#F8741B'
    ctx.beginPath()
    ctx.arc(180, 250, 70, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 12
    ctx.beginPath()
    ctx.moveTo(145, 252)
    ctx.lineTo(172, 280)
    ctx.lineTo(220, 222)
    ctx.stroke()
    ctx.fillStyle = '#171412'
    ctx.font = font(800, 34)
    ctx.fillText(t('scr.paid'), 180, 400)
    ctx.font = `700 44px ${isAr() ? FONT_AR : FONT_LA}`
    ctx.fillText(isAr() ? '١٬٩٢٠ ر.س' : 'SAR 1,920', 180, 470)
    ctx.fillStyle = '#7A706C'
    ctx.font = font(500, 22)
    ctx.fillText(isAr() ? 'حجز مباشر · وحدة ١٢' : 'Direct booking · Unit 12', 180, 520)
    s.tex.needsUpdate = true
  }
  return { ...s, draw }
}

// ------------------------------------------------------------ invoice paper
export function invoicePaper() {
  const s = makeScreen(512, 720)
  const draw = () => {
    const { ctx } = s
    ctx.fillStyle = '#fbfaf6'
    ctx.fillRect(0, 0, 512, 720)
    setDir(ctx)
    const x = isAr() ? 470 : 42
    ctx.fillStyle = '#171412'
    ctx.font = font(800, 34)
    ctx.fillText(t('scr.invoice'), x, 80)
    ctx.fillStyle = '#7A706C'
    ctx.font = font(500, 20)
    ctx.fillText(isAr() ? 'وحدة ١٢ · ٣ ليالٍ' : 'Unit 12 · 3 nights', x, 118)
    ctx.fillStyle = '#e8e2d9'
    for (let i = 0; i < 6; i++) ctx.fillRect(42, 170 + i * 46, 428, 3)
    ctx.fillStyle = '#5D5551'
    for (let i = 0; i < 5; i++) {
      ctx.fillRect(isAr() ? 300 : 42, 188 + i * 46, 170 - (i % 3) * 30, 12)
      ctx.fillRect(isAr() ? 42 : 400, 188 + i * 46, 70, 12)
    }
    // QR
    const qx = isAr() ? 42 : 330
    const qy = 470
    ctx.fillStyle = '#171412'
    for (let i = 0; i < 21; i++)
      for (let j = 0; j < 21; j++) {
        const finder = (i < 7 && j < 7) || (i > 13 && j < 7) || (i < 7 && j > 13)
        const on = finder ? (i % 6 === 0 || j % 6 === 0 || (i % 14 > 1 && i % 14 < 5 && j % 14 > 1 && j % 14 < 5)) : Math.sin(i * 12.9 + j * 78.2) * 43758 % 1 > 0.5
        if (on) ctx.fillRect(qx + i * 6.6, qy + j * 6.6, 6.6, 6.6)
      }
    // ZATCA seal
    const sx = isAr() ? 360 : 140
    ctx.strokeStyle = '#F8741B'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.arc(sx, 540, 62, 0, Math.PI * 2)
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.fillStyle = '#D1560A'
    ctx.font = `700 26px ${FONT_LA}`
    ctx.fillText('ZATCA', sx, 534)
    ctx.font = font(600, 18)
    ctx.fillText(isAr() ? 'مختومة' : 'Sealed', sx, 562)
    s.tex.needsUpdate = true
  }
  return { ...s, draw }
}

// ------------------------------------------------------------ service tablet
export function serviceTablet() {
  const s = makeScreen(800, 520)
  let cur = -99
  const draw = (step: number, force = false) => {
    if (step === cur && !force) return
    cur = step
    const { ctx } = s
    ctx.fillStyle = '#171412'
    ctx.fillRect(0, 0, 800, 520)
    setDir(ctx)
    const x = isAr() ? 760 : 40
    ctx.fillStyle = '#FAF8F5'
    ctx.font = font(700, 30)
    ctx.fillText(t('scr.task'), x, 60)
    const rows = ['l.s1', 'l.s2', 'l.s3', 'l.s4', 'l.s5', 'l.s6', 'l.s7']
    rows.forEach((k, i) => {
      const y = 110 + i * 56
      const done = i < step
      const active = i === step
      ctx.fillStyle = active ? 'rgba(248,116,27,0.16)' : 'rgba(250,248,245,0.04)'
      roundRect(ctx, 30, y - 34, 740, 46, 10)
      ctx.fill()
      ctx.fillStyle = done ? '#5fd38d' : active ? '#F8741B' : 'rgba(250,248,245,0.25)'
      ctx.beginPath()
      ctx.arc(isAr() ? 740 : 60, y - 11, 8, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = done || active ? '#FAF8F5' : 'rgba(250,248,245,0.4)'
      ctx.font = font(active ? 700 : 500, 24)
      ctx.fillText(t(k), isAr() ? 715 : 85, y - 3)
    })
    s.tex.needsUpdate = true
  }
  return { ...s, draw }
}

// ------------------------------------------------------------ small text plaque
export function plaque(text: string, w = 256, h = 128, bg = '#2b2520', fg = '#e9dccb') {
  const s = makeScreen(w, h)
  const draw = () => {
    const { ctx } = s
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = fg
    ctx.textAlign = 'center'
    ctx.font = `700 ${h * 0.55}px ${FONT_AR}`
    ctx.fillText(text, w / 2, h * 0.7)
    s.tex.needsUpdate = true
  }
  return { ...s, draw }
}
