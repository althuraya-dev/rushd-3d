import { BufferGeometry, Float32BufferAttribute } from 'three'

/**
 * A fabric sheet laid over a bed: flat on top, rolling over the long sides and the foot with a soft
 * radius and hanging down, with faint wrinkles. Local frame: x runs from the pillow end (0) to the
 * foot (len), z across the bed (-half..half), y = 0 at the top surface.
 */
export function drapeGeometry(len: number, half: number, drop: number, opts: { radius?: number; wrinkle?: number; seed?: number; nx?: number; nz?: number } = {}) {
  const r = opts.radius ?? 0.07
  const wr = opts.wrinkle ?? 0.012
  const seed = opts.seed ?? 1
  const nx = opts.nx ?? 48
  const nz = opts.nz ?? 56
  const arc = (r * Math.PI) / 2
  const hang = Math.max(0, drop - r)
  // unrolled sheet extents: top + roll + hang, on both sides and at the foot
  const Wz = 2 * (half + arc + hang)
  const Lx = len + arc + hang
  const fold = (e: number) => {
    // distance e past the edge -> [outward offset, downward offset]
    if (e <= 0) return [0, 0]
    if (e < arc) {
      const a = e / r
      return [r * Math.sin(a), r * (1 - Math.cos(a))]
    }
    return [r, r + (e - arc)]
  }
  const pos: number[] = []
  const uv: number[] = []
  for (let i = 0; i <= nx; i++) {
    const u = (i / nx) * Lx
    for (let j = 0; j <= nz; j++) {
      const w = (j / nz - 0.5) * Wz
      const ez = Math.abs(w) - half
      const ex = u - len
      const [oz, dz] = fold(ez)
      const [ox, dx] = fold(ex)
      let z = ez > 0 ? Math.sign(w) * (half + oz) : w
      let x = ex > 0 ? len + ox : u
      let y = -Math.max(dz, dx)
      // corners: where both sides hang, pull the cloth in a little so it gathers instead of tearing
      if (ez > 0 && ex > 0) {
        const k = Math.min(1, Math.min(ez, ex) / (arc + 0.05))
        z -= Math.sign(w) * oz * 0.25 * k
        x -= ox * 0.25 * k
        y = -Math.max(dz, dx) - Math.min(dz, dx) * 0.15
      }
      // soft wrinkles: low on the top, stronger where it hangs
      const hangK = Math.min(1, -y / Math.max(0.01, drop))
      const n = Math.sin(u * 7.3 + seed) * Math.sin(w * 5.1 + seed * 1.7) + 0.5 * Math.sin(u * 15.7 + w * 9.3 + seed * 2.3)
      y += n * wr * (0.35 + hangK * 0.4)
      if (ez > arc) z += Math.sign(w) * n * wr * 0.8
      if (ex > arc) x += n * wr * 0.8
      pos.push(x, y, z)
      uv.push(u / 1.2, w / 1.2)
    }
  }
  const idx: number[] = []
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const a = i * (nz + 1) + j
      const b = a + nz + 1
      idx.push(a, a + 1, b, b, a + 1, b + 1)
    }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
