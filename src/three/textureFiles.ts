/**
 * Texture list + an early fetch that lives in the main chunk: the images download and decode
 * (off the main thread, via createImageBitmap) while the 3D chunk is still loading.
 */
import { state } from '../core/store'

const BASE = '/textures/'
/** 2048 px on desktop; phones get the 1024 px '_m' variant */
const HALF_ON_MOBILE = new Set(['travColor', 'travNormal', 'paveColor', 'paveNormal', 'oakColor'])
export const FILES = {
  travColor: 'travertine_color.jpg',
  travNormal: 'travertine_normal.jpg',
  travRough: 'travertine_rough.jpg',
  paveColor: 'paving_color.jpg',
  paveNormal: 'paving_normal.jpg',
  paveRough: 'paving_rough.jpg',
  oakColor: 'oak_color.jpg',
  oakNormal: 'oak_normal.jpg',
  sandColor: 'sand_color.jpg',
  sandNormal: 'sand_normal.jpg',
  concColor: 'concrete_color.jpg',
  concNormal: 'concrete_normal.jpg',
  linenColor: 'linen_color.jpg',
  linenNormal: 'linen_normal.jpg',
  waterNormal: 'water_normal.jpg',
  asphalt: 'asphalt_color.jpg',
  cityColor: 'city_color.jpg',
  cityEmissive: 'city_emissive.jpg',
  frond: 'frond.webp',
  leaves: 'leaves.png',
  olive: 'olive_leaves.png',
  grass: 'grass.png',
  trunk: 'trunk_color.jpg',
  trunkNormal: 'trunk_normal.jpg',
  logo: 'logo_white.png',
  logoMark: 'logo_mark_white.png',
} as const

export type TexKey = keyof typeof FILES

let started: Record<TexKey, Promise<ImageBitmap | HTMLImageElement>> | null = null
let loadedCount = 0
const listeners = new Set<(p: number) => void>()
export const onTextureProgress = (f: (p: number) => void) => {
  listeners.add(f)
  f(loadedCount / Object.keys(FILES).length)
  return () => listeners.delete(f)
}

function viaImage(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => res(img)
    img.onerror = rej
    img.src = url
  })
}

async function one(url: string): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap !== 'function') return viaImage(url)
  const r = await fetch(url)
  const blob = await r.blob()
  return createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
}

export function startTextureFetch() {
  if (started) return started
  const total = Object.keys(FILES).length
  started = Object.fromEntries(
    Object.entries(FILES).map(([k, f]) => {
      const file = state.mobile && HALF_ON_MOBILE.has(k) ? f.replace('.jpg', '_m.jpg') : f
      const p = one(BASE + file).then((img) => {
        loadedCount++
        listeners.forEach((l) => l(loadedCount / total))
        return img
      })
      return [k, p]
    }),
  ) as Record<TexKey, Promise<ImageBitmap | HTMLImageElement>>
  return started
}
