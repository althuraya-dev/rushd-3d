import {
  BufferGeometry,
  Camera,
  Float32BufferAttribute,
  HalfFloatType,
  Mesh,
  Object3D,
  OrthographicCamera,
  PMREMGenerator,
  WebGLCubeRenderTarget,
  WebGLRenderTarget,
  type Material,
  type WebGLRenderer,
} from 'three'

/**
 * Shader warm-up. Every program is *created* up front (non-blocking with KHR_parallel_shader_compile)
 * and only used once the driver reports it ready, so the first frames never stall on compiles.
 */

let pmrem: PMREMGenerator | null = null
/** Builds the PMREM programs once (they are shared through the renderer's program cache). */
export function warmPMREM(gl: WebGLRenderer) {
  if (pmrem) return
  pmrem = new PMREMGenerator(gl)
  const rt = new WebGLCubeRenderTarget(16, { type: HalfFloatType })
  const out = pmrem.fromCubemap(rt.texture)
  out.dispose()
  rt.dispose()
  // the generator (and its materials) stays alive so its programs stay cached
}

const tri = (() => {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  g.setAttribute('uv', new Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2))
  return g
})()
const ortho = new OrthographicCamera(-1, 1, 1, -1, 0, 1)

/** Collects the materials used by post-processing passes (fullscreen quads nested in the passes). */
export function collectMaterials(root: unknown, out = new Set<Material>(), seen = new WeakSet<object>(), depth = 0) {
  if (!root || typeof root !== 'object' || depth > 5 || seen.has(root)) return out
  seen.add(root)
  const o = root as Record<string, unknown> & { isMaterial?: boolean; isMesh?: boolean; isObject3D?: boolean; isScene?: boolean; isCamera?: boolean; isTexture?: boolean; isWebGLRenderer?: boolean; isRenderTarget?: boolean; isBufferGeometry?: boolean; material?: unknown }
  if (o.isMaterial) {
    out.add(o as unknown as Material)
    return out
  }
  if (o.isMesh) {
    const m = o.material
    if (Array.isArray(m)) m.forEach((x) => collectMaterials(x, out, seen, depth + 1))
    else collectMaterials(m, out, seen, depth + 1)
    return out
  }
  if (o.isScene || o.isCamera || o.isObject3D || o.isTexture || o.isWebGLRenderer || o.isRenderTarget || o.isBufferGeometry) return out
  if (ArrayBuffer.isView(o)) return out
  for (const v of Object.values(o)) {
    if (!v || typeof v !== 'object') continue
    if (Array.isArray(v)) v.forEach((x) => collectMaterials(x, out, seen, depth + 1))
    else if (v instanceof Map) v.forEach((x) => collectMaterials(x, out, seen, depth + 1))
    else collectMaterials(v, out, seen, depth + 1)
  }
  return out
}

/** Creates the programs for loose materials (fullscreen passes) for both screen and render-target output. */
export function compileMaterials(gl: WebGLRenderer, mats: Iterable<Material>, targets: (WebGLRenderTarget | null)[]) {
  const holder = new Object3D()
  for (const m of mats) holder.add(new Mesh(tri, m))
  return compileObject(gl, holder, ortho, null, targets)
}

/** compileAsync for each output variant (render target = linear output, null = screen) */
export function compileObject(gl: WebGLRenderer, obj: Object3D, cam: Camera, targetScene: Object3D | null, targets: (WebGLRenderTarget | null)[]) {
  const prev = gl.getRenderTarget()
  const jobs: Promise<unknown>[] = []
  for (const t of targets) {
    gl.setRenderTarget(t)
    jobs.push(gl.compileAsync(obj, cam, (targetScene ?? null) as never).catch(() => undefined))
  }
  gl.setRenderTarget(prev)
  return Promise.all(jobs)
}

let linearRT: WebGLRenderTarget | null = null
/** a tiny render target used only to select the linear-output program variants */
export function linearTarget() {
  if (!linearRT) linearRT = new WebGLRenderTarget(4, 4, { type: HalfFloatType })
  return linearRT
}
