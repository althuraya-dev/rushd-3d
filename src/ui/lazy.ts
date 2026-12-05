import { useRef } from 'react'
import { CH, type ChapterId } from '../core/chapters'
import { state, useStore } from '../core/store'

/**
 * True once the journey is near one of the given chapters (and the world has finished loading),
 * then stays true. Screens, logos and card photos use it so they never compete with first load.
 */
export function useNear(ids: ChapterId[], radius = 1) {
  const latched = useRef(false)
  const near = useStore(() => {
    if (!state.loaded) return false
    return ids.some((id) => Math.abs(state.chapter - CH[id]) <= radius)
  })
  if (near) latched.current = true
  return latched.current
}

export const BRAND = {
  airbnb: '/brands/channels/airbnb.svg',
  booking: '/brands/channels/booking.svg',
  expedia: '/brands/channels/expedia-2024-trim.png',
  agoda: '/brands/channels/agoda-trim.png',
  vrbo: '/brands/channels/vrbo-trim.png',
  tourism: '/brands/gov/ministry-of-tourism-trim.png',
  zatca: '/brands/gov/zatca-trim.png',
  gathern: '/brands/channels/gathern.svg',
  mada: '/brands/pay/mada-logo.svg',
  visa: '/brands/pay/visa-logo.svg',
  applepay: '/brands/pay/apple-pay.png',
} as const
export type BrandKey = keyof typeof BRAND

export const BRAND_NAME: Record<BrandKey, string> = {
  airbnb: 'Airbnb',
  booking: 'Booking.com',
  expedia: 'Expedia',
  agoda: 'Agoda',
  vrbo: 'Vrbo',
  tourism: 'Ministry of Tourism',
  zatca: 'ZATCA · Zakat, Tax and Customs Authority',
  gathern: 'Gathern',
  mada: 'mada',
  visa: 'Visa',
  applepay: 'Apple Pay',
}
