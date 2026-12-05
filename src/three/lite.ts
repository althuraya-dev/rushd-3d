import { Material, MeshLambertMaterial, type Light, type Mesh, type MeshStandardMaterial, type Object3D } from 'three'

/**
 * Lite 3D mode (software WebGL: WARP / SwiftShader / llvmpipe). Every pixel is shaded on the CPU, so:
 * - plain standard materials are drawn with Lambert copies (no specular / IBL maths), kept in sync with
 *   their originals every frame (the scene animates colours, emissive strengths and opacities);
 * - materials with custom shader code (windows, district, skyline) stay standard but lose their
 *   normal / roughness / metalness / AO maps;
 * - the small interior point lights are switched off (each one is a loop in every pixel of every material).
 */
const pairs: [MeshStandardMaterial, MeshLambertMaterial][] = []
const swapped = new Map<Material, Material>()
const base = Material.prototype.onBeforeCompile

function lambertOf(s: MeshStandardMaterial) {
  let l = swapped.get(s) as MeshLambertMaterial | undefined
  if (l) return l
  l = new MeshLambertMaterial({
    name: s.name,
    color: s.color,
    map: s.map,
    emissive: s.emissive,
    emissiveMap: s.emissiveMap,
    emissiveIntensity: s.emissiveIntensity,
    transparent: s.transparent,
    opacity: s.opacity,
    alphaTest: s.alphaTest,
    alphaMap: s.alphaMap,
    side: s.side,
    depthWrite: s.depthWrite,
    depthTest: s.depthTest,
    flatShading: s.flatShading,
    fog: s.fog,
    toneMapped: s.toneMapped,
    vertexColors: s.vertexColors,
    blending: s.blending,
    polygonOffset: s.polygonOffset,
    polygonOffsetFactor: s.polygonOffsetFactor,
    polygonOffsetUnits: s.polygonOffsetUnits,
  })
  // metals have no environment to reflect here: a little darker reads as metal against the plaster
  if (s.metalness > 0.5) l.color = s.color.clone().multiplyScalar(0.75)
  swapped.set(s, l)
  pairs.push([s, l])
  return l
}

const stripped = new WeakSet<Material>()
function strip(s: MeshStandardMaterial) {
  if (stripped.has(s)) return
  stripped.add(s)
  s.normalMap = null
  s.roughnessMap = null
  s.metalnessMap = null
  s.aoMap = null
  s.bumpMap = null
  s.alphaToCoverage = false
  s.needsUpdate = true
}

export function liteMaterials(root: Object3D) {
  root.traverse((o) => {
    // (the lobby's main light stays: without it the lobby and the office are black)
    if ((o as Light).isLight && (o as Light).type === 'PointLight' && !o.userData.keepLite) o.visible = false
    const mesh = o as Mesh
    if (!mesh.material) return
    const one = (m: Material): Material => {
      const s = m as MeshStandardMaterial
      if (!s.isMeshStandardMaterial) return m
      if (s.onBeforeCompile !== base || s.customProgramCacheKey !== Material.prototype.customProgramCacheKey) {
        strip(s)
        return s
      }
      return lambertOf(s)
    }
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(one) : one(mesh.material)
  })
}

/** copies the animated values of the originals onto their lite copies (once per frame) */
export function syncLite() {
  for (const [s, l] of pairs) {
    l.emissiveIntensity = s.emissiveIntensity
    l.opacity = s.opacity
    l.visible = s.visible
    if (l.map !== s.map) {
      l.map = s.map
      l.needsUpdate = true
    }
    if (s.metalness <= 0.5) l.color.copy(s.color)
    l.emissive.copy(s.emissive)
  }
}
