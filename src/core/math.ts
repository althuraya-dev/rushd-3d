export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
/** 0 before a, ramps to 1 at b, holds, ramps down from c to 0 at d */
export const window4 = (v: number, a: number, b: number, c: number, d: number) =>
  smoothstep(a, b, v) * (1 - smoothstep(c, d, v))
export const damp = (current: number, target: number, lambda: number, dt: number) =>
  lerp(current, target, 1 - Math.exp(-lambda * dt))
export const fract = (v: number) => v - Math.floor(v)
export const hash = (n: number) => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453)

/** Cubic hermite easing with configurable end velocities (0 = rest, 1 = linear) */
export const hermite = (u: number, v0: number, v1: number) => {
  const u2 = u * u
  const u3 = u2 * u
  return -2 * u3 + 3 * u2 + v0 * (u3 - 2 * u2 + u) + v1 * (u3 - u2)
}

/** Arabic-Indic digits */
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'
export const arDigits = (s: string | number) => String(s).replace(/[0-9]/g, (d) => AR_DIGITS[+d])
