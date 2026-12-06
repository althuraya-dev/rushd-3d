import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, IcosahedronGeometry, Matrix4, PlaneGeometry, Quaternion, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { hash } from '../core/math'

/**
 * Date palm trunk: near-uniform column with a slight base flare, a knobbly silhouette from the old
 * leaf bases (the texture and normal map carry the boots), and a wider "boot" collar under the crown
 * from which the fronds emerge.
 */
export function palmTrunk(h = 8, lean = 0.35) {
  const radial = 16
  const g = new CylinderGeometry(1, 1, h, radial, Math.max(16, Math.round(h * 3)), true)
  g.translate(0, h / 2, 0)
  const p = g.attributes.position
  const uv = g.attributes.uv
  const TILE_H = 1.46 // metres per texture tile vertically (3 tiles around the trunk)
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    const t = y / h
    const flare = 1 + 0.32 * Math.exp(-y * 2.2)
    const knobs = 1 + 0.035 * Math.sin((y / 0.182) * Math.PI * 2 + Math.atan2(p.getZ(i), p.getX(i)) * 2)
    const r = (0.33 + 0.03 * Math.sin(t * Math.PI)) * flare * knobs
    const ang = Math.atan2(p.getZ(i), p.getX(i))
    p.setX(i, Math.cos(ang) * r + lean * t * t * h * 0.12)
    p.setZ(i, Math.sin(ang) * r)
    uv.setXY(i, uv.getX(i) * 3, y / TILE_H)
  }
  g.computeVertexNormals()
  // boot collar: old leaf bases flaring out under the crown
  const cx = lean * h * 0.12
  const boot = new CylinderGeometry(0.58, 0.36, 1.25, radial, 6, true)
  const bp = boot.attributes.position
  const buv = boot.attributes.uv
  for (let i = 0; i < bp.count; i++) {
    const y = bp.getY(i)
    const ang = Math.atan2(bp.getZ(i), bp.getX(i))
    const wob = 1 + 0.08 * Math.sin(ang * 7 + y * 9)
    bp.setX(i, bp.getX(i) * wob)
    bp.setZ(i, bp.getZ(i) * wob)
    buv.setXY(i, buv.getX(i) * 3, (y + h) / TILE_H)
  }
  boot.translate(cx, h - 0.2, 0)
  boot.computeVertexNormals()
  const out = mergeGeometries([g.toNonIndexed(), boot.toNonIndexed()])!
  return { geo: out, top: new Vector3(cx, h + 0.3, 0) }
}

/**
 * Date palm crown: fronds spiral out at the golden angle. The youngest stand almost upright, mature
 * ones arch out and droop under their own weight, the oldest few are dry and hang against the trunk.
 * Each frond is a strip folded into a V along its rachis (leaflets rise from the midrib), rolling a
 * little along its length; the texture atlas holds a live (top half) and a dry (bottom half) frond.
 */
export function palmCrown(top: Vector3, count = 18, seg = 12) {
  const parts: BufferGeometry[] = []
  const K = seg <= 3 ? 3 : 5
  const UP = new Vector3(0, 1, 0)
  const GOLD = 2.39996
  for (let j = 0; j < count; j++) {
    const a = count > 1 ? j / (count - 1) : 0.5 // age: 0 youngest (top) .. 1 oldest (bottom)
    const dry = count >= 16 && a > 0.93
    const th = j * GOLD + (hash(j * 1.3) - 0.5) * 0.5
    const dirH = new Vector3(Math.cos(th), 0, Math.sin(th))
    const side0 = new Vector3(-Math.sin(th), 0, Math.cos(th))
    let elev = 1.32 - a * 1.95 + (hash(j * 3.1) - 0.5) * 0.22
    let bend = 0.25 + a * 1.05 + hash(j * 5.3) * 0.2
    let L = (2.5 + 1.9 * Math.min(1, a * 1.7)) * (0.9 + hash(j * 7.7) * 0.2)
    if (dry) {
      elev = -1.15 + hash(j) * 0.2
      bend = 0.15
      L = 3.0 + hash(j * 2.2) * 0.6
    }
    const halfW = L * 0.15
    const fold = (dry ? 0.12 : 0.5) * (0.8 + hash(j * 9.1) * 0.4) // V fold of the leaflets, radians
    const roll = (hash(j * 4.4) - 0.5) * 0.9
    const vRow = dry ? 0 : 0.5
    const pos: number[] = []
    const uv: number[] = []
    const idx: number[] = []
    const c = top.clone().addScaledVector(dirH, 0.18).add(new Vector3(0, -a * 0.55, 0))
    for (let i = 0; i <= seg; i++) {
      const t = i / seg
      const pitch = elev - bend * Math.pow(t, 1.6)
      const tan = dirH.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(UP, Math.sin(pitch)).normalize()
      if (i > 0) c.addScaledVector(tan, L / seg)
      // frame: side stays horizontal-ish, rolled about the rachis toward the tip
      const r = roll * t
      const up = new Vector3().crossVectors(side0, tan).normalize()
      if (up.y < 0) up.negate()
      const side = side0.clone().multiplyScalar(Math.cos(r)).addScaledVector(up, Math.sin(r))
      const upR = up.clone().multiplyScalar(Math.cos(r)).addScaledVector(side0, -Math.sin(r))
      const w = halfW * (1 - 0.15 * t)
      const sag = (0.08 + a * 0.22) * t // older fronds: leaflet tips droop
      for (let k = 0; k < K; k++) {
        const sv = (k / (K - 1)) * 2 - 1
        const q = c
          .clone()
          .addScaledVector(side, sv * w * Math.cos(fold))
          .addScaledVector(upR, Math.abs(sv) * w * Math.sin(fold) - sag * sv * sv * w)
        pos.push(q.x, q.y, q.z)
        uv.push(0.012 + t * 0.985, vRow + 0.5 * (k / (K - 1)))
      }
    }
    for (let i = 0; i < seg; i++) {
      for (let k = 0; k < K - 1; k++) {
        const p0 = i * K + k
        const p1 = p0 + K
        idx.push(p0, p1, p0 + 1, p0 + 1, p1, p1 + 1)
      }
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    g.computeVertexNormals()
    // bias normals upward: foliage reads soft and sunlit instead of faceted
    const n = g.attributes.normal
    for (let i = 0; i < n.count; i++) {
      const v = new Vector3(n.getX(i), n.getY(i), n.getZ(i))
      if (v.y < 0) v.negate()
      v.lerp(UP, 0.45).normalize()
      n.setXYZ(i, v.x, v.y, v.z)
    }
    parts.push(g)
  }
  return mergeGeometries(parts)!
}

/** Leafy dome made of crossed alpha cards (shrubs, olive canopies) */
export function leafCluster(cards = 7, size = 1.3, seed = 1) {
  const parts: BufferGeometry[] = []
  const m = new Matrix4()
  const q = new Quaternion()
  for (let i = 0; i < cards; i++) {
    const g = new PlaneGeometry(size, size)
    const yaw = hash(seed + i * 1.7) * Math.PI
    const pitch = (hash(seed + i * 3.3) - 0.5) * 1.1
    q.setFromAxisAngle(new Vector3(0, 1, 0), yaw).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), pitch))
    const off = new Vector3((hash(seed + i * 5.1) - 0.5) * size * 0.4, size * 0.42 + (hash(seed + i * 2.9) - 0.5) * size * 0.25, (hash(seed + i * 4.3) - 0.5) * size * 0.4)
    m.compose(off, q, new Vector3(1, 1, 1))
    g.applyMatrix4(m)
    // normals pointing outward from the cluster centre (rounder lighting)
    const p = g.attributes.position
    const n = g.attributes.normal
    for (let k = 0; k < p.count; k++) {
      const v = new Vector3(p.getX(k), p.getY(k) - size * 0.3, p.getZ(k)).normalize()
      n.setXYZ(k, v.x, v.y, v.z)
    }
    parts.push(g)
  }
  return mergeGeometries(parts)!
}

/** Grass tuft: two crossed vertical cards */
export function grassTuft(size = 0.9) {
  const a = new PlaneGeometry(size, size)
  a.translate(0, size / 2, 0)
  const b = a.clone().rotateY(Math.PI / 2)
  const c = a.clone().rotateY(Math.PI / 4)
  return mergeGeometries([a, b, c])!
}

/** Irregular boulder */
export function boulder(seed = 1) {
  const g = new IcosahedronGeometry(1, 1).toNonIndexed()
  const p = g.attributes.position
  const cache = new Map<string, number>()
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`
    let k = cache.get(key)
    if (k === undefined) {
      k = 0.75 + hash(seed + cache.size * 1.31) * 0.45
      cache.set(key, k)
    }
    p.setXYZ(i, p.getX(i) * k * 1.3, Math.max(p.getY(i) * k * 0.7, -0.2), p.getZ(i) * k)
  }
  g.computeVertexNormals()
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = p.getX(i) * 0.3
    uv[i * 2 + 1] = p.getY(i) * 0.3
  }
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  return g
}

/** Olive tree: trunk + a few canopy clusters */
export function oliveTree() {
  const trunk = new CylinderGeometry(0.07, 0.13, 1.9, 7)
  trunk.translate(0, 0.95, 0)
  const canopy: BufferGeometry[] = []
  const spots = [
    [0, 2.2, 0, 1.6],
    [0.55, 1.9, 0.2, 1.2],
    [-0.5, 2.0, -0.25, 1.25],
    [0.1, 2.6, -0.3, 1.1],
  ]
  spots.forEach(([x, y, z, s], i) => {
    const g = leafCluster(6, s, 11 + i * 3)
    g.translate(x, y - s * 0.4, z)
    canopy.push(g)
  })
  return { trunk, canopy: mergeGeometries(canopy)! }
}
