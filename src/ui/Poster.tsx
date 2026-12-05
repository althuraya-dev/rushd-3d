import { useEffect, useRef } from 'react'
import { CHAPTERS } from '../core/chapters'
import { emit, state, useStore } from '../core/store'

/**
 * Fallback for devices without a usable GPU: pre-rendered stills of the same world,
 * cross-faded by scroll position, so the journey and copy stay intact.
 */
export function Poster({ live = false }: { live?: boolean }) {
  const loaded = useStore(() => state.loaded)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const imgs = Array.from(ref.current?.querySelectorAll('img') ?? [])
    let raf = 0
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const s = Math.max(0, Math.min(CHAPTERS.length - 1, state.s - 0.35))
      imgs.forEach((img, i) => {
        const v = Math.max(0, 1 - Math.abs(s - i) * 1.6)
        img.style.opacity = v.toFixed(3)
        // fetch a still only when it is about to be needed
        if (v > 0 || Math.abs(s - i) < 1.2) img.loading = 'eager'
      })
    }
    loop()
    return () => cancelAnimationFrame(raf)
  }, [])
  const dir = state.mobile ? '/posters/m-' : '/posters/'
  return (
    <div className={`poster${live ? ' poster--live' : ''}${live && loaded ? ' is-out' : ''}`} ref={ref} aria-hidden="true">
      {CHAPTERS.map((c, i) => (
        <img
          key={c.id}
          src={`${dir}${c.id}.jpg`}
          alt=""
          loading={i === 0 ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={i === 0 ? 'high' : 'auto'}
          onLoad={
            i === 0
              ? () => {
                  if (!state.posterReady) {
                    state.posterReady = true
                    emit()
                  }
                }
              : undefined
          }
        />
      ))}
    </div>
  )
}
