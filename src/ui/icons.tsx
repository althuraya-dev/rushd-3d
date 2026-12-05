/**
 * Small line icons in the style of the Rushd app (1.6 px strokes, round joins, 24 px grid).
 * Used by the hero service chips, in-world event cards and status lines instead of dot bullets.
 */
export const ICONS = {
  calendar: 'M4 6.5h16V20H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4',
  calendarCheck: 'M4 6.5h16V20H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4M9 15.2l2.1 2 4-4',
  chat: 'M4.5 5.5h15v10.5H10l-4.5 3.5V16H4.5z',
  key: 'M10.6 13.4L19.5 4.5M16.5 7.5l2.2 2.2M14.3 9.7l1.6 1.6M11.5 16a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0z',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14.5v2.5',
  card: 'M3.5 6.5h17v11h-17zM3.5 10h17M7 14.5h4',
  cardOff: 'M3.5 6.5h17v11h-17zM3.5 10h17M4 4l16 16',
  receipt: 'M6.5 3.5h11V20.5l-2.75-1.8-2.75 1.8-2.75-1.8-2.75 1.8zM9.5 8h5M9.5 11.5h5M9.5 15h3',
  broom: 'M14.5 3.5L10.2 12M7 11.5l6.2 3-1.7 6H4.5l1-4.2zM8.2 20.5l1-3.4M11 20.5l.8-2.8',
  user: 'M12 11.5a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5zM4.5 20.5a7.5 7.5 0 0 1 15 0',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M15.5 4.4a3.5 3.5 0 0 1 0 6.3M17.5 14a6 6 0 0 1 4 6',
  moon: 'M19.5 14.5A7.5 7.5 0 1 1 9.5 4.5a6 6 0 0 0 10 10z',
  doorOut: 'M13.5 4H5.5v16h8M10 12h10M17 9l3 3-3 3',
  check: 'M5 12.5l4.2 4L19 7',
  checkCircle: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM8.3 12.3l2.5 2.4 4.9-5',
  tag: 'M3.5 12V4.5H11l9.5 9.5-7.5 7.5zM7.8 8.8h.01',
  trend: 'M3.5 17l6-6 4 4 7-7M15 8h5.5v5.5',
  wrench: 'M14.5 6.5a4 4 0 0 0 4.9 5L11 19.9a2 2 0 0 1-2.9-2.9l8.4-8.4a4 4 0 0 0-2-2.1zM14.5 6.5l3-3',
  chart: 'M4.5 20V11M10 20V5M15.5 20v-7M20.5 20H3.5',
  truck: 'M3 6.5h11v9.5H3zM14 9.5h4l3 3.5V16h-7M7 19.5a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM17 19.5a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z',
  camera: 'M4 8h3.5l1.8-2.5h5.4L16.5 8H20v11H4zM12 16.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  building: 'M3 20.5h18M5 20.5V10l7-5 7 5v10.5M9.5 20.5v-5h5v5',
  tower: 'M5 20.5V4.5h9v16M14 9.5h5v11M8 8h3M8 11.5h3M8 15h3M3.5 20.5h17',
  layers: 'M12 3.5l8.5 4.5-8.5 4.5L3.5 8zM3.5 12.5l8.5 4.5 8.5-4.5M3.5 16.5L12 21l8.5-4.5',
  alert: 'M12 4l9 16H3zM12 10v4.5M12 17.2h.01',
  sync: 'M19.5 8.5A8 8 0 0 0 5 7M4.5 15.5A8 8 0 0 0 19 17M19.5 4v4.5H15M4.5 20v-4.5H9',
  bulb: 'M9.5 17.5h5M10 20.5h4M12 3.5a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2v1h5v-1c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3.5z',
  clock: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5V12l3 2',
  home: 'M3.5 11L12 4l8.5 7v9.5h-17zM9.5 20.5v-5.5h5v5.5',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  shield: 'M12 3.5l7.5 3v5.5c0 4.4-3.2 7.6-7.5 8.5-4.3-.9-7.5-4.1-7.5-8.5V6.5zM8.8 12l2.3 2.2 4.2-4.4',
  bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',
  phone: 'M7.5 3h9a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM10.5 18h3',
} as const
export type IconName = keyof typeof ICONS

export function Icon({ name, size = 16, stroke = 1.6, className = '' }: { name: IconName; size?: number; stroke?: number; className?: string }) {
  return (
    <svg className={`ic ${className}`} viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  )
}

/** icon for an in-world label key */
export function iconFor(key: string): IconName {
  const k = key
  if (/^l\.(booking12|n5|acc1)$/.test(k)) return 'calendar'
  if (/^l\.(confirmed)$/.test(k)) return 'calendarCheck'
  if (/^l\.(welcome|n1|u1)$/.test(k)) return 'chat'
  if (/^l\.(code|acc2|n2|acc4)$/.test(k)) return 'key'
  if (/^l\.(payment|m1|n6)$/.test(k)) return 'card'
  if (/^l\.(m2)$/.test(k)) return 'receipt'
  if (/^l\.(m3|a\.rev)$/.test(k)) return 'trend'
  if (/^l\.(cleaning|n3|u4|s2)$/.test(k)) return 'broom'
  if (/^l\.(acc3)$/.test(k)) return 'user'
  if (/^l\.(u2)$/.test(k)) return 'moon'
  if (/^l\.(u3|s1)$/.test(k)) return 'doorOut'
  if (/^l\.(u5|s4)$/.test(k)) return 'camera'
  if (/^l\.(u6)$/.test(k)) return 'checkCircle'
  if (/^l\.(s3)$/.test(k)) return 'truck'
  if (/^l\.(s5)$/.test(k)) return 'shield'
  if (/^l\.(s6|s7|n7)$/.test(k)) return 'wrench'
  if (/^l\.(n4|a\.i2)$/.test(k)) return 'tag'
  if (/^l\.(n8|a\.occ|a\.i3)$/.test(k)) return 'chart'
  if (/^l\.(a\.adr)$/.test(k)) return 'tag'
  if (/^l\.(a\.i1)$/.test(k)) return 'bulb'
  if (/^l\.c\.units$/.test(k)) return 'home'
  if (/^l\.c\.bookings$/.test(k)) return 'calendar'
  if (/^l\.c\.guests$/.test(k)) return 'users'
  if (/^l\.c\.payments$/.test(k)) return 'card'
  if (/^l\.c\.locks$/.test(k)) return 'lock'
  if (/^l\.c\.cleaning$/.test(k)) return 'broom'
  if (/^l\.c\.maintenance$/.test(k)) return 'wrench'
  if (/^l\.c\.vendors$/.test(k)) return 'truck'
  if (/^l\.c\.analytics$/.test(k)) return 'chart'
  if (/^l\.net\.owners$/.test(k)) return 'home'
  if (/^l\.net\.operators$/.test(k)) return 'tower'
  if (/^l\.net\.vendors$/.test(k)) return 'truck'
  if (/^l\.net\.channels$/.test(k)) return 'layers'
  if (/^l\.net\.gov$/.test(k)) return 'building'
  if (/^l\.(core|net\.rushd)$/.test(k)) return 'grid'
  if (/^l\.(rates)$/.test(k)) return 'tag'
  if (/^l\.(availability|calendar)$/.test(k)) return 'calendar'
  if (/^l\.x/.test(k)) return 'alert'
  if (/^l\.y/.test(k)) return 'check'
  return 'checkCircle'
}
