import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { Color, InstancedMesh, MeshBasicMaterial, Object3D } from 'three'
import { hash } from '../core/math'
import { GeoBuilder } from './geom'
import { B, ROOF_Y } from './layout'
import type { Mats } from './materials'
import { leafCluster, oliveTree } from './plants'
import { sky } from './timeOfDay'

const D = ROOF_Y + B.slab // deck level 56.5

function buildRoof() {
  const deck = new GeoBuilder(2.4)
  const h = B.shaftHalf + 0.25
  deck.span(-14.7, D, -9.7, -h, D + 0.03, 9.6)
  deck.span(h, D, -9.7, 14.7, D + 0.03, 9.6)
  deck.span(-h, D, -9.7, h, D + 0.03, -h)
  deck.span(-h, D, h, h, D + 0.03, 9.6)
  const stone = new GeoBuilder(2.4)
  const oak = new GeoBuilder(1.2)
  const lights: [number, number, number, number][] = []
  for (const [x0, x1] of [
    [-14.2, -3.6],
    [3.6, 14.2],
  ]) {
    const z0 = -1.5
    const z1 = 9.0
    const top = D + 3.2
    for (const x of [x0, x1]) for (const z of [z0, z1]) stone.span(x - 0.22, D, z - 0.22, x + 0.22, top, z + 0.22)
    stone.span(x0 - 0.22, top, z0 - 0.22, x1 + 0.22, top + 0.35, z0 + 0.22)
    stone.span(x0 - 0.22, top, z1 - 0.22, x1 + 0.22, top + 0.35, z1 + 0.22)
    stone.span(x0 - 0.22, top, z0, x0 + 0.22, top + 0.35, z1)
    stone.span(x1 - 0.22, top, z0, x1 + 0.22, top + 0.35, z1)
    for (let x = x0 + 0.3; x < x1 - 0.2; x += 0.36) oak.span(x, top + 0.05, z0, x + 0.09, top + 0.3, z1)
    lights.push([(x0 + x1) / 2, top - 0.02, z1 - 0.3, x1 - x0])
    lights.push([(x0 + x1) / 2, top - 0.02, z0 + 0.3, x1 - x0])
    // lounge
    stone.span(x0 + 2.2, D, 3.0, x0 + 4.2, D + 0.4, 4.6)
  }
  // front planters
  for (const [x0, x1] of [
    [-14.3, -3.2],
    [3.2, 14.3],
  ])
    stone.span(x0, D, 9.05, x1, D + 0.65, 9.55)
  const fabric = new GeoBuilder(1)
  for (const x0 of [-14.2, 3.6]) {
    fabric.span(x0 + 0.8, D, 1.0, x0 + 5.6, D + 0.42, 1.9)
    fabric.span(x0 + 0.8, D + 0.42, 1.0, x0 + 5.6, D + 0.85, 1.25)
    fabric.span(x0 + 0.8, D, 5.6, x0 + 5.6, D + 0.42, 6.5)
    fabric.span(x0 + 0.8, D + 0.42, 6.25, x0 + 5.6, D + 0.85, 6.5)
  }
  return { deck: deck.build(), stone: stone.build(), oak: oak.build(), fabric: fabric.build(), lights }
}

export function Rooftop({ m }: { m: Mats }) {
  const g = useMemo(buildRoof, [])
  const lightMat = useMemo(() => new MeshBasicMaterial({ color: new Color('#ffd09a'), toneMapped: false }), [])
  const shrubs = useRef<InstancedMesh>(null)
  const geo = useMemo(() => leafCluster(7, 0.9, 9), [])
  const olive = useMemo(oliveTree, [])
  const items = useMemo(() => {
    const out: [number, number, number][] = []
    for (let i = 0; i < 34; i++) {
      const side = i % 2 ? 1 : -1
      const x = side * (3.6 + hash(i * 1.3) * 10.4)
      out.push([x, D + 0.6, 9.3 + (hash(i * 2.1) - 0.5) * 0.3])
    }
    return out
  }, [])
  useLayoutEffect(() => {
    const o = new Object3D()
    items.forEach((p, i) => {
      o.position.set(...p)
      o.rotation.y = hash(i) * 6
      o.scale.setScalar(0.7 + hash(i * 3) * 0.6)
      o.updateMatrix()
      shrubs.current!.setMatrixAt(i, o.matrix)
    })
    shrubs.current!.instanceMatrix.needsUpdate = true
    shrubs.current!.computeBoundingSphere()
  }, [items])
  useFrame(() => {
    lightMat.color.setRGB(1, 0.8, 0.56).multiplyScalar(0.3 + sky.night * 3.5)
  })
  return (
    <group>
      <mesh geometry={g.deck} material={m.paving} receiveShadow />
      <mesh geometry={g.stone} material={m.stone} castShadow receiveShadow />
      <mesh geometry={g.oak} material={m.oak} castShadow />
      <mesh geometry={g.fabric} material={m.sofa} receiveShadow />
      <instancedMesh ref={shrubs} args={[geo, m.leaves, items.length]} castShadow />
      {[
        [-13.2, 7.6],
        [13.2, 7.6],
        [-1.0, -8.2],
      ].map(([x, z]) => (
        <group key={x} position={[x, D, z]}>
          <mesh material={m.stone} position={[0, 0.35, 0]}>
            <boxGeometry args={[1.3, 0.7, 1.3]} />
          </mesh>
          <group position={[0, 0.7, 0]} scale={1.1}>
            <mesh geometry={olive.trunk} material={m.trunk} />
            <mesh geometry={olive.canopy} material={m.olive} />
          </group>
        </group>
      ))}
      {g.lights.map(([x, y, z, w], i) => (
        <mesh key={i} material={lightMat} position={[x, y, z]}>
          <boxGeometry args={[w - 0.6, 0.03, 0.05]} />
        </mesh>
      ))}
    </group>
  )
}
