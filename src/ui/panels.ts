import type { ChapterId } from '../core/chapters'

/** When each chapter's copy is visible (local progress in/out ramps), tuned to the camera holds */
export const PANEL_WINDOWS: Record<ChapterId, [number, number, number, number]> = {
  hero: [-1, -0.5, 0.3, 0.52],
  problem: [0.1, 0.2, 0.9, 0.99],
  audience: [0.12, 0.22, 0.9, 0.99],
  channels: [0.26, 0.36, 0.88, 0.98],
  access: [0.38, 0.48, 0.9, 0.99],
  unit: [0.04, 0.14, 0.86, 0.95],
  night: [0.44, 0.54, 0.92, 1.0],
  mobile: [0.1, 0.22, 0.9, 0.99],
  core: [0.3, 0.42, 0.9, 0.99],
  money: [0.48, 0.58, 0.92, 1.0],
  services: [0.32, 0.42, 0.93, 1.0],
  network: [0.42, 0.52, 0.92, 1.0],
  champions: [0.18, 0.3, 0.92, 1.0],
  analytics: [0.42, 0.52, 0.92, 1.0],
  faq: [0.1, 0.22, 0.9, 0.99],
  final: [0.22, 0.38, 5, 6],
}

/** where a nav jump should land inside a chapter (local progress) so the copy is already visible */
export const landing = (id: ChapterId) => {
  const w = PANEL_WINDOWS[id]
  return Math.max(0, Math.min(0.9, w[1] + 0.04))
}
