import { useFrame, useThree } from '@react-three/fiber'
import { useMemo } from 'react'
import { Vector3 } from 'three'
import { state } from '../core/store'
import { LABELS, type LabelDef } from './labelDefs'
import { labelRegistry, type LabelNodes } from './labelRegistry'

const v = new Vector3()
const camDir = new Vector3()
const toP = new Vector3()

interface Box {
  x: number
  y: number
  w: number
  h: number
}
const overlap = (a: Box, b: Box, pad: number) =>
  a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y

/** pill/card sizes, re-measured now and then (logos load late, language changes) */
const sizes = new WeakMap<HTMLElement, { w: number; h: number; at: number }>()
/** smoothed displacement of each label away from obstacles (no jumping between solutions) */
const shift = new Map<string, { x: number; y: number }>()

const PRIORITY: Record<string, number> = { card: 0, event: 1, insight: 2, kpi: 2, fixed: 3, noise: 3, tag: 4, node: 5 }

interface Item {
  d: LabelDef
  n: LabelNodes
  o: number
  ax: number
  ay: number
  side: 'l' | 'r' | 't' | 'b'
  box: Box
  want: Box
}

/** screen areas the labels must never cover: the nav, the chapter copy, the journey timeline */
let obstacles: Box[] = []
let navBottom = 88
let measuredAt = -99
function measureObstacles(frame: number) {
  // (lite software mode: every 24 frames - each measure forces a layout of the whole page)
  if (frame - measuredAt < (state.soft ? 24 : 8)) return
  measuredAt = frame
  const list: Box[] = []
  const nav = document.querySelector('.nav')
  navBottom = nav ? Math.max(56, nav.getBoundingClientRect().bottom) : state.mobile ? 76 : 88
  document.querySelectorAll<HTMLElement>('[data-panel]').forEach((p) => {
    if (Number(p.dataset.v ?? 0) < 0.2) return
    const inner = p.querySelector('.panel__inner')
    if (!inner) return
    const r = inner.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) list.push({ x: r.left, y: r.top, w: r.width, h: r.height })
  })
  const j = document.querySelector('.journey.is-on')
  if (j) {
    j.querySelectorAll('.journey__list, .journey__current').forEach((el) => {
      const r = el.getBoundingClientRect()
      if (r.width > 2 && r.height > 2 && getComputedStyle(el).display !== 'none') list.push({ x: r.left, y: r.top, w: r.width, h: r.height })
    })
  }
  obstacles = list
}

/** Projects every visible label anchor into screen space each frame (no React renders),
 *  then lays the pills and cards out so none is cut by the viewport, the nav or the copy column,
 *  and none covers another. */
export function LabelProjector() {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const defs = useMemo(() => (state.mobile ? LABELS.filter((l) => l.mobile) : LABELS), [])
  const frame = useMemo(() => ({ n: 0 }), [])
  useFrame((_, dt) => {
    frame.n++
    const s = state.s
    const t = state.heroClock
    camera.getWorldDirection(camDir)
    measureObstacles(frame.n)
    const W = size.width
    const H = size.height
    const m = state.mobile ? 8 : 12
    const top = navBottom + m
    const items: Item[] = []
    for (const d of defs) {
      const n = labelRegistry.get(d.id)
      if (!n || !n.pill) continue
      let o = state.loaded ? d.vis(s, t) : 0
      if (o > 0.005) {
        toP.copy(d.pos).sub(camera.position)
        if (toP.dot(camDir) <= 0.5) o = 0
      }
      if (o <= 0.005) {
        hide(n)
        shift.delete(d.id)
        continue
      }
      v.copy(d.pos).project(camera)
      const ax = (v.x * 0.5 + 0.5) * W
      const ay = (-v.y * 0.5 + 0.5) * H
      const dx = state.mobile ? (d.mdx ?? 0) : d.dx
      const dy = state.mobile ? (d.mdy ?? -40) : d.dy
      const px = ax + dx
      const py = ay + dy
      const side = dx > 8 ? 'r' : dx < -8 ? 'l' : dy > 0 ? 'b' : 't'
      const el = n.pill.firstElementChild as HTMLElement | null
      let sz = sizes.get(n.pill)
      if (el && (!sz || !sz.w || frame.n - sz.at > (state.soft ? 90 : 30))) {
        sz = { w: el.offsetWidth, h: el.offsetHeight, at: frame.n }
        sizes.set(n.pill, sz)
      }
      const w = sz?.w || 160
      const h = sz?.h || 32
      const bx = side === 'r' ? px : side === 'l' ? px - w : px - w / 2
      const by = side === 't' ? py - h : side === 'b' ? py : py - h / 2
      const want = { x: bx, y: by, w, h }
      items.push({ d, n, o, ax, ay, side, want, box: { ...want } })
    }
    items.sort((a, b) => (PRIORITY[a.d.variant] ?? 9) - (PRIORITY[b.d.variant] ?? 9))

    const placed: Box[] = []
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 9)
    for (const it of items) {
      const b = it.box
      const clampIn = () => {
        b.x = Math.min(Math.max(b.x, m), Math.max(m, W - m - b.w))
        b.y = Math.min(Math.max(b.y, top), Math.max(top, H - m - b.h))
      }
      clampIn()
      const pad = it.d.variant === 'card' ? 10 : 6
      // push out of the hard obstacles (copy column, timeline) and the labels already placed
      for (let pass = 0; pass < 6; pass++) {
        let moved = false
        for (const o of [...obstacles, ...placed]) {
          if (!overlap(b, o, pad)) continue
          const cands = [
            { x: o.x - pad - b.w, y: b.y },
            { x: o.x + o.w + pad, y: b.y },
            { x: b.x, y: o.y - pad - b.h },
            { x: b.x, y: o.y + o.h + pad },
          ].filter((c) => c.x >= m - 0.5 && c.x + b.w <= W - m + 0.5 && c.y >= top - 0.5 && c.y + b.h <= H - m + 0.5)
          if (!cands.length) continue
          cands.sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))
          b.x = cands[0].x
          b.y = cands[0].y
          moved = true
        }
        if (!moved) break
      }
      // smooth the displacement so a label never jumps between two solutions
      const prev = shift.get(it.d.id)
      const ox = b.x - it.want.x
      const oy = b.y - it.want.y
      const sx = prev ? prev.x + (ox - prev.x) * k : ox
      const sy = prev ? prev.y + (oy - prev.y) * k : oy
      shift.set(it.d.id, { x: sx, y: sy })
      b.x = it.want.x + sx
      b.y = it.want.y + sy
      clampIn()
      // still colliding with the copy or another label: this one waits (no clipped or stacked pills)
      const blocked = obstacles.some((o) => overlap(b, o, 2)) || placed.some((o) => overlap(b, o, 2))
      if (blocked) {
        hide(it.n)
        continue
      }
      placed.push({ ...b })
      show(it, b)
    }
  })
  return null
}

function hide(n: LabelNodes) {
  if (!n.shown) return
  n.pill.style.opacity = '0'
  n.pill.style.visibility = 'hidden'
  if (n.dot) n.dot.style.opacity = '0'
  if (n.line) n.line.style.opacity = '0'
  n.shown = false
}

function show(it: Item, b: Box) {
  const { n, o, side, ax, ay } = it
  // back from the box to the pill's anchor point (the CSS translate depends on the side)
  const px = side === 'r' ? b.x : side === 'l' ? b.x + b.w : b.x + b.w / 2
  const py = side === 't' ? b.y + b.h : side === 'b' ? b.y : b.y + b.h / 2
  n.pill.style.visibility = 'visible'
  n.pill.style.opacity = o.toFixed(3)
  n.pill.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`
  n.pill.dataset.side = side
  if (n.dot) {
    n.dot.style.opacity = o.toFixed(3)
    n.dot.style.transform = `translate3d(${ax.toFixed(1)}px, ${ay.toFixed(1)}px, 0)`
  }
  if (n.line) {
    // the leader meets the nearest edge of the box
    const lx = Math.min(Math.max(ax, b.x), b.x + b.w)
    const ly = Math.min(Math.max(ay, b.y), b.y + b.h)
    n.line.setAttribute('x1', ax.toFixed(1))
    n.line.setAttribute('y1', ay.toFixed(1))
    n.line.setAttribute('x2', lx.toFixed(1))
    n.line.setAttribute('y2', ly.toFixed(1))
    n.line.style.opacity = (o * 0.9).toFixed(3)
  }
  n.shown = true
}
