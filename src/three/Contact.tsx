import { useMemo } from 'react'
import { CanvasTexture, Color, CylinderGeometry, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three'
import type { Mats } from './materials'
import { leafCluster } from './plants'

/**
 * Soft contact shadows for interior furniture: a baked, blurred rounded-rectangle "occlusion" laid
 * just above the floor under each piece. Real shadow maps only capture the key light; these give
 * the grounding that bounce light leaves under beds, desks and machines (and cost one quad each).
 */
let tex: CanvasTexture | null = null
function contactTexture() {
  if (tex) return tex
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  g.filter = 'blur(14px)'
  g.fillStyle = 'rgba(0,0,0,1)'
  g.beginPath()
  g.roundRect(26, 26, 76, 76, 18)
  g.fill()
  tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  return tex
}
let mat: MeshBasicMaterial | null = null
const plane = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)

export type Contact = { x: number; y: number; z: number; w: number; d: number; o?: number; r?: number }

export function ContactShadows({ items }: { items: Contact[] }) {
  const m = useMemo(() => {
    if (!mat) mat = new MeshBasicMaterial({ map: contactTexture(), color: new Color('#000000'), transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    return mat
  }, [])
  return (
    <>
      {items.map((it, i) => (
        <mesh key={i} geometry={plane} position={[it.x, it.y, it.z]} rotation-y={it.r ?? 0} scale={[it.w * 1.45, 1, it.d * 1.45]} renderOrder={1}>
          <primitive object={m} attach="material" />
        </mesh>
      ))}
    </>
  )
}

const pot = new CylinderGeometry(0.2, 0.15, 0.42, 20).translate(0, 0.21, 0)
let leaves: ReturnType<typeof leafCluster> | null = null

/** a potted indoor plant: stone-tone pot, a dense leaf cluster, its own contact shadow */
export function Plant({ m, x, y, z, s = 1 }: { m: Mats; x: number; y: number; z: number; s?: number }) {
  const g = useMemo(() => (leaves ??= leafCluster(9, 0.75, 7)), [])
  return (
    <group position={[x, y, z]} scale={s}>
      <mesh geometry={pot} material={m.plantPot} castShadow receiveShadow />
      <mesh geometry={g} material={m.leaves} position={[0, 0.95, 0]} castShadow />
      <ContactShadows items={[{ x: 0, y: 0.006, z: 0, w: 0.5, d: 0.5 }]} />
    </group>
  )
}
