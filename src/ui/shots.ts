/**
 * Real Rushd product screens. High-DPI captures (desktop 1440x900 @2x = 2880x1800, phone 390x844 @3x =
 * 1170x2532) live in /screens-hd; the earlier 1x captures stay as the small `srcset` candidate.
 */
import { state } from '../core/store'

export type ShotKind = 'd' | 'p'
/** screens captured in English (capture-time text swap of the prototype: same design, same data) */
const EN = new Set(['Main', 'Automation', 'Finance', 'PublicSite', 'Owners', 'RushdAI', 'Reports', 'Bookings', 'Availability', 'Integrations', 'AccessControl', 'Messages', 'Tasks', 'Marketplace', 'Vendors', 'Notifications'])
/** true when the English capture is used (its layout is mirrored: sidebar on the left) */
export const isEn = (k: string) => state.lang === 'en' && EN.has(k)
export const hd = (kind: ShotKind, k: string) => (isEn(k) ? `/screens-hd-en/${kind}-${k}.webp` : `/screens-hd/${kind}-${k}.webp`)
/** a crop box [x0, y0, x1, y1] of the Arabic layout, mirrored for the English capture */
export const mirrorBox = (k: string, b: [number, number, number, number]): [number, number, number, number] => (isEn(k) ? [1 - b[2], b[1], 1 - b[0], b[3]] : b)
const lo = (kind: ShotKind, k: string) => `/screens/${kind}-${k}.jpg`
/** srcset for a whole screen shown at `sizes` CSS px: the browser picks 1x or HD per DPR */
export const shotSet = (kind: ShotKind, k: string) => (isEn(k) ? `${hd(kind, k)} ${kind === 'd' ? 2880 : 1170}w` : `${lo(kind, k)} ${kind === 'd' ? 1280 : 540}w, ${hd(kind, k)} ${kind === 'd' ? 2880 : 1170}w`)
export const SHOT_W = { d: 2880, p: 1170 } as const
export const SHOT_H = { d: 1800, p: 2532 } as const
