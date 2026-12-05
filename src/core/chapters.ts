export type ChapterId =
  | 'hero'
  | 'problem'
  | 'audience'
  | 'channels'
  | 'access'
  | 'unit'
  | 'night'
  | 'mobile'
  | 'core'
  | 'money'
  | 'services'
  | 'network'
  | 'champions'
  | 'analytics'
  | 'faq'
  | 'final'

export interface Chapter {
  id: ChapterId
  /** scroll length in viewport heights */
  vh: number
  /** UI theme for text over this part of the world */
  theme: 'light' | 'dark'
}

export const CHAPTERS: Chapter[] = [
  { id: 'hero', vh: 170, theme: 'light' },
  { id: 'problem', vh: 240, theme: 'light' },
  { id: 'audience', vh: 190, theme: 'light' },
  { id: 'channels', vh: 260, theme: 'light' },
  { id: 'access', vh: 230, theme: 'light' },
  { id: 'unit', vh: 360, theme: 'light' },
  { id: 'night', vh: 270, theme: 'dark' },
  { id: 'mobile', vh: 200, theme: 'dark' },
  { id: 'core', vh: 210, theme: 'dark' },
  { id: 'money', vh: 230, theme: 'dark' },
  { id: 'services', vh: 250, theme: 'dark' },
  { id: 'network', vh: 230, theme: 'light' },
  { id: 'champions', vh: 210, theme: 'light' },
  { id: 'analytics', vh: 230, theme: 'light' },
  { id: 'faq', vh: 200, theme: 'dark' },
  { id: 'final', vh: 190, theme: 'dark' },
]

export const CH = Object.fromEntries(CHAPTERS.map((c, i) => [c.id, i])) as Record<ChapterId, number>

/** local progress (0..1) of chapter `id` for chapter position s */
export const local = (s: number, id: ChapterId) => {
  const v = s - CH[id]
  return v < 0 ? 0 : v > 1 ? 1 : v
}

/** Navigation entries (the brief's fixed nav) mapped to world chapters */
export const NAV: { key: string; chapter: ChapterId }[] = [
  { key: 'nav.product', chapter: 'channels' },
  { key: 'nav.how', chapter: 'access' },
  { key: 'nav.features', chapter: 'night' },
  { key: 'nav.environment', chapter: 'network' },
  { key: 'nav.faq', chapter: 'faq' },
]
