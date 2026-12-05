import { BoxGeometry, BufferAttribute, BufferGeometry, Float32BufferAttribute, Matrix4, PlaneGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * Collects boxes/planes with world-space planar UVs (so one texture tiles
 * consistently in metres across every piece) and merges them into one geometry.
 */
export class GeoBuilder {
  parts: BufferGeometry[] = []
  tile: number
  constructor(tile = 2.4) {
    this.tile = tile
  }

  /** axis-aligned box from centre + size; optional rotation around Y */
  box(cx: number, cy: number, cz: number, w: number, h: number, d: number, rotY = 0, tile = this.tile) {
    if (w <= 0 || h <= 0 || d <= 0) return this
    const g = new BoxGeometry(w, h, d)
    if (rotY) g.applyMatrix4(new Matrix4().makeRotationY(rotY))
    g.translate(cx, cy, cz)
    worldUV(g, tile)
    this.parts.push(g)
    return this
  }

  /** box from min/max corners */
  span(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, tile = this.tile) {
    return this.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), 0, tile)
  }

  add(g: BufferGeometry, uv = true) {
    if (uv) worldUV(g, this.tile)
    this.parts.push(g)
    return this
  }

  build(): BufferGeometry {
    const parts = this.parts.map((p) => (p.index ? p : p))
    const allIndexed = parts.every((p) => p.index)
    const norm = allIndexed ? parts : parts.map((p) => (p.index ? p.toNonIndexed() : p))
    const g = norm.length ? mergeGeometries(norm, false)! : new BufferGeometry()
    g.computeBoundingSphere()
    g.computeBoundingBox()
    parts.forEach((p) => p.dispose())
    this.parts = []
    return g
  }
}

/** planar UVs from world position, chosen by dominant normal axis */
export function worldUV(g: BufferGeometry, tile: number) {
  const pos = g.attributes.position
  const nrm = g.attributes.normal
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const ax = Math.abs(nrm.getX(i))
    const ay = Math.abs(nrm.getY(i))
    const az = Math.abs(nrm.getZ(i))
    let u: number
    let v: number
    if (ax >= ay && ax >= az) {
      u = z
      v = y
    } else if (ay >= az) {
      u = x
      v = z
    } else {
      u = x
      v = y
    }
    uv[i * 2] = u / tile
    uv[i * 2 + 1] = v / tile
  }
  g.setAttribute('uv', new BufferAttribute(uv, 2))
}

export type Facing = 'z+' | 'z-' | 'x+' | 'x-'

const ROT: Record<Facing, Matrix4> = {
  'z+': new Matrix4(),
  'z-': new Matrix4().makeRotationY(Math.PI),
  'x+': new Matrix4().makeRotationY(Math.PI / 2),
  'x-': new Matrix4().makeRotationY(-Math.PI / 2),
}

/** Builds the facade window panes with per-window attributes for the interior shader */
export class WindowBuilder {
  parts: BufferGeometry[] = []
  add(cx: number, cy: number, cz: number, w: number, h: number, facing: Facing, seed: number, unit: number) {
    const g = new PlaneGeometry(w, h)
    g.applyMatrix4(ROT[facing])
    g.translate(cx, cy, cz)
    const n = g.attributes.position.count
    const uv = g.attributes.uv.array as Float32Array
    g.setAttribute('aWin', new Float32BufferAttribute(Array.from(uv), 2))
    g.setAttribute('aSeed', new Float32BufferAttribute(new Array(n).fill(seed), 1))
    g.setAttribute('aUnit', new Float32BufferAttribute(new Array(n).fill(unit), 1))
    const size: number[] = []
    for (let i = 0; i < n; i++) size.push(w, h)
    g.setAttribute('aSize', new Float32BufferAttribute(size, 2))
    this.parts.push(g)
  }
  build() {
    const g = this.parts.length ? mergeGeometries(this.parts, false)! : new BufferGeometry()
    g.computeBoundingSphere()
    this.parts.forEach((p) => p.dispose())
    this.parts = []
    return g
  }
}

export const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z)
