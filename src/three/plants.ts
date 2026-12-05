import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, IcosahedronGeometry, Matrix4, PlaneGeometry, Quaternion, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { hash } from '../core/math'

/** Date palm trunk: tapered, gently curved, banded texture */
export function palmTrunk(h = 8, lean = 0.35) {
  const g = new CylinderGeometry(0.2, 0.3, h, 10, 16, true)
  g.translate(0, h / 2, 0)
  const p = g.attributes.position
  const uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    const t = y / h
    p.setX(i, p.getX(i) + lean * t * t * h * 0.12)
    uv.setY(i, uv.getY(i) * h * 0.55)
  }
  g.computeVertexNormals()
  // crown boot (old leaf bases)
  const boot = new IcosahedronGeometry(0.55, 1)
  boot.scale(1, 0.9, 1)
  boot.translate(lean * h * 0.12, h + 0.1, 0)
  const bootUv = new Float32Array(boot.attributes.position.count * 2)
  boot.setAttribute('uv', new Float32BufferAttribute(bootUv, 2))
  const parts = [g.toNonIndexed(), boot.index ? boot.toNonIndexed() : boot]
  const out = mergeGeometries(parts)!
  return { geo: out, top: new Vector3(lean * h * 0.12, h + 0.25, 0) }
}

/** Crown of arching fronds as textured strips */
export function palmCrown(top: Vector3, count = 18, seg = 12) {
  const parts: BufferGeometry[] = []

  for (let j = 0; j < count; j++) {
    const th = (j / count) * Math.PI * 2 + hash(j) * 0.4
    const tier = j % 3
    const elev = [0.75, 0.3, -0.15][tier] + (hash(j * 3.1) - 0.5) * 0.25
    const L = 3.6 + hash(j * 7.7) * 1.4
    const dir = new Vector3(Math.cos(th), 0, Math.sin(th))
    const side = new Vector3(-Math.sin(th), 0, Math.cos(th))
    const pos: number[] = []
    const uv: number[] = []
    const idx: number[] = []
    const halfW = 0.85
    for (let i = 0; i <= seg; i++) {
      const t = i / seg
      // arch: starts rising at `elev`, gravity bends it down
      const a = elev - t * t * 1.6
      const d = t * L
      const c = top
        .clone()
        .addScaledVector(dir, Math.cos(elev * 0.5) * d)
        .add(new Vector3(0, Math.sin(elev) * d * 0.9 - t * t * L * 0.68, 0))
      // leaflets rise from the rachis in a V and narrow toward the tip
      const vee = 0.34 * (1 - t * 0.6)
      const w = halfW * (0.55 + 0.45 * Math.sin(Math.min(1, t * 1.6 + 0.15) * Math.PI * 0.5)) * (1 - t * 0.35)
      const sideTilt = new Vector3(0, -Math.sin(a) * 0.12, 0)
      for (let k = 0; k < 3; k++) {
        const s = k - 1
        const p = c.clone().addScaledVector(side, s * w).add(sideTilt.clone().multiplyScalar(s)).add(new Vector3(0, s === 0 ? 0 : vee * w, 0))
        pos.push(p.x, p.y, p.z)
        uv.push(t, k / 2)
      }
    }
    for (let i = 0; i < seg; i++) {
      for (let k = 0; k < 2; k++) {
        const a = i * 3 + k
        const b = a + 3
        idx.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    g.computeVertexNormals()
    // bias normals upward for softer foliage shading
    const n = g.attributes.normal
    for (let i = 0; i < n.count; i++) {
      const v = new Vector3(n.getX(i), n.getY(i), n.getZ(i))
      if (v.y < 0) v.negate()
      v.lerp(new Vector3(0, 1, 0), 0.5).normalize()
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
