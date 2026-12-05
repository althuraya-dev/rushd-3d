import { use } from 'react'
import { NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture } from 'three'
import { state } from '../core/store'
import { FILES, startTextureFetch, type TexKey } from './textureFiles'

export type { TexKey }
export type Textures = Record<TexKey, Texture>

const COLOR_KEYS: TexKey[] = [
  'travColor', 'paveColor', 'oakColor', 'sandColor', 'concColor', 'linenColor', 'asphalt',
  'cityColor', 'cityEmissive', 'frond', 'leaves', 'olive', 'grass', 'trunk', 'logo', 'logoMark',
]
const CLAMP_KEYS: TexKey[] = ['frond', 'leaves', 'olive', 'grass', 'logo', 'logoMark']

let texPromise: Promise<Textures> | null = null

/** Textures decoded off the main thread (ImageBitmap); the fetch starts with the page (see main.tsx). */
function loadAll(): Promise<Textures> {
  if (texPromise) return texPromise
  const bitmaps = startTextureFetch()
  const keys = Object.keys(FILES) as TexKey[]
  const aniso = state.mobile ? 4 : 8
  texPromise = Promise.all(keys.map((k) => bitmaps[k])).then((imgs) => {
    if (/[?&]debug/.test(location.search)) console.info('[rushd] textures ready at', Math.round(performance.now()))
    const out = {} as Textures
    keys.forEach((k, i) => {
      const tx = new Texture(imgs[i] as never)
      // bitmaps are decoded pre-flipped (imageOrientation: 'flipY'); plain images are flipped on upload
      tx.flipY = !(typeof ImageBitmap !== 'undefined' && imgs[i] instanceof ImageBitmap)
      tx.colorSpace = COLOR_KEYS.includes(k) ? SRGBColorSpace : NoColorSpace
      if (!CLAMP_KEYS.includes(k)) tx.wrapS = tx.wrapT = RepeatWrapping
      tx.anisotropy = aniso
      tx.needsUpdate = true
      out[k] = tx
    })
    return out
  })
  return texPromise
}

export function useTex(): Textures {
  return use(loadAll())
}
