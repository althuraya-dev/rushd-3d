import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  DataTexture,
  Color,
  ExtrudeGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  Texture,
  type WebGLRenderer,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { CH, type ChapterId } from '../core/chapters'
import { state, useStore } from '../core/store'
import { glowTexture } from './canvasTex'

/**
 * Real Rushd screens on premium devices built in code: an aluminium laptop, a glass phone with a
 * titanium frame, and a slim wall display. Screen images load lazily when their chapter is near,
 * with sRGB, mipmaps and anisotropic filtering; a black additive glass layer adds the reflection.
 */

// ------------------------------------------------------------------ lazy screen textures
const cache = new Map<string, Promise<Texture>>()
function loadScreen(src: string, gl: WebGLRenderer): Promise<Texture> {
  // phones: the in-world devices are a few hundred pixels tall, so the 1x captures are plenty and the
  // 2880 px uploads (with their mip chains) no longer stall the frames that bring a chapter in
  // desktop: the 1440 px versions (half the HD captures) - an in-world screen is a few hundred pixels
  // wide, and uploading 2880 px textures with their mip chains stalled the frames that bring a chapter in
  const url = state.mobile ? src.replace('/screens-hd/', '/screens/').replace('.webp', '.jpg') : src.replace('/screens-hd/', '/screens-md/')
  let p = cache.get(url)
  if (p) return p
  p = fetch(url)
    .then((r) => r.blob())
    .then((b) => createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))
    .then((img) => {
      const t = new Texture(img as never)
      t.flipY = false
      t.colorSpace = SRGBColorSpace
      t.generateMipmaps = true
      t.minFilter = LinearMipmapLinearFilter
      t.magFilter = LinearFilter
      // screens are seen at grazing angles on desks: full anisotropy keeps the UI text sharp
      t.anisotropy = gl.capabilities.getMaxAnisotropy()
      t.needsUpdate = true
      // upload (and build the mip chain) now, not on the frame that first shows it
      gl.initTexture(t)
      return t
    })
  cache.set(url, p)
  return p
}

function useNearChapters(ids: ChapterId[]) {
  const latched = useRef(false)
  const near = useStore(() => state.loaded && ids.some((id) => Math.abs(state.chapter - CH[id]) <= 1))
  if (near) latched.current = true
  return latched.current
}

/** screen material that swaps between real screenshots; `pick` returns the index each frame */
function useScreenMaterial(urls: string[], near: ChapterId[], pick?: () => number) {
  const gl = useThree((s) => s.gl)
  const on = useNearChapters(near)
  const [texs, setTexs] = useState<(Texture | null)[]>(() => urls.map(() => null))
  // created with a (dark) map from the start, so the program compiled at load already samples a texture
  // and the real screenshot arriving later does not trigger a shader compile mid-scroll
  const mat = useMemo(() => new MeshBasicMaterial({ color: new Color('#0d0d0e'), map: placeholder(), toneMapped: false }), [])
  useEffect(() => {
    if (!on) return
    let alive = true
    urls.forEach((u, i) =>
      loadScreen(u, gl).then((t) => {
        if (!alive) return
        setTexs((prev) => {
          const n = prev.slice()
          n[i] = t
          return n
        })
      }),
    )
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, gl, urls.join('|')])
  const cur = useRef(-1)
  useFrame(() => {
    const i = Math.max(0, Math.min(urls.length - 1, pick ? pick() : 0))
    const t = texs[i] ?? texs.find(Boolean) ?? null
    const key = t ? i : -2
    if (key === cur.current) return
    cur.current = key
    mat.map = t ?? placeholder()
    // a lit LCD: slightly below white so the UI keeps its contrast under bloom
    mat.color.set(t ? '#ededed' : '#0d0d0e')
  })
  return mat
}

let ph: Texture | null = null
function placeholder() {
  if (!ph) {
    ph = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
    ph.colorSpace = SRGBColorSpace
    ph.needsUpdate = true
  }
  return ph
}

// ------------------------------------------------------------------ shared materials
let shared: ReturnType<typeof makeShared> | null = null
function makeShared() {
  const alu = new MeshStandardMaterial({ color: '#c8c6c2', metalness: 1, roughness: 0.34, envMapIntensity: 1.1 })
  const aluDark = new MeshStandardMaterial({ color: '#5d5b58', metalness: 1, roughness: 0.4, envMapIntensity: 1 })
  const titanium = new MeshStandardMaterial({ color: '#8f8a84', metalness: 1, roughness: 0.28, envMapIntensity: 1.2 })
  const bezel = new MeshStandardMaterial({ color: '#060607', metalness: 0, roughness: 0.12, envMapIntensity: 1 })
  const back = new MeshStandardMaterial({ color: '#2a2826', metalness: 0.2, roughness: 0.5 })
  // additive glass: black diffuse adds nothing, only the environment reflection and highlights add up
  const glass = new MeshStandardMaterial({ color: '#000', metalness: 0, roughness: 0.06, envMapIntensity: 0.9, transparent: true, blending: AdditiveBlending, depthWrite: false })
  const keys = keyboardTexture()
  const keyMat = new MeshStandardMaterial({ map: keys, color: '#ffffff', roughness: 0.6, metalness: 0.1 })
  const pad = new MeshStandardMaterial({ color: '#b9b7b3', metalness: 0.9, roughness: 0.22 })
  const glow = new MeshBasicMaterial({ map: glowTexture(), color: new Color('#dfe6ff').multiplyScalar(0.5), transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false })
  return { alu, aluDark, titanium, bezel, back, glass, keyMat, pad, glow }
}
const mats = () => (shared ??= makeShared())

function keyboardTexture() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 200
  const g = c.getContext('2d')!
  g.fillStyle = '#9d9a96'
  g.fillRect(0, 0, 512, 200)
  g.fillStyle = '#141414'
  const rows = [14, 14, 13, 12, 11]
  rows.forEach((n, r) => {
    const kw = (496 - (n - 1) * 4) / n
    for (let i = 0; i < n; i++) {
      const w = r === 4 && i === Math.floor(n / 2) ? kw * 4 : kw
      if (r === 4 && i > Math.floor(n / 2) && i < Math.floor(n / 2) + 4) continue
      g.beginPath()
      g.roundRect(8 + i * (kw + 4), 8 + r * 38, w, 33, 4)
      g.fill()
    }
  })
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

function roundedRect(w: number, h: number, r: number) {
  const s = new Shape()
  const x = -w / 2
  const y = -h / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.quadraticCurveTo(x + w, y, x + w, y + r)
  s.lineTo(x + w, y + h - r)
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  s.lineTo(x + r, y + h)
  s.quadraticCurveTo(x, y + h, x, y + h - r)
  s.lineTo(x, y + r)
  s.quadraticCurveTo(x, y, x + r, y)
  return s
}
/** flat rounded rectangle with 0..1 UVs */
function roundedPlane(w: number, h: number, r: number) {
  const g = new ShapeGeometry(roundedRect(w, h, r), 6)
  const p = g.attributes.position
  const uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5)
  return g
}
function slab(w: number, h: number, r: number, d: number) {
  const bev = Math.min(d * 0.3, 0.0015)
  const g = new ExtrudeGeometry(roundedRect(w - bev * 2, h - bev * 2, Math.max(0.0005, r - bev)), { depth: d - bev * 2, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 3, curveSegments: 6 })
  g.translate(0, 0, -d / 2 + bev)
  return g
}

// ------------------------------------------------------------------ laptop (≈ 14" class)
const LW = 0.312
const LD = 0.218
const LH = 0.0155
export function Laptop({ urls, near, pick, open = 1.92, glowOn = true, ...props }: { urls: string[]; near: ChapterId[]; pick?: () => number; open?: number; glowOn?: boolean } & JSX_Group) {
  const m = mats()
  const screen = useScreenMaterial(urls, near, pick)
  const g = useMemo(
    () => ({
      base: new RoundedBoxGeometry(LW, LH, LD, 4, 0.0055),
      lid: new RoundedBoxGeometry(LW, LD - 0.006, 0.0055, 4, 0.0026),
      bezel: roundedPlane(LW - 0.006, LD - 0.012, 0.008),
      screen: roundedPlane(0.288, 0.18, 0.003),
      keys: roundedPlane(0.272, 0.104, 0.004),
      pad: roundedPlane(0.118, 0.074, 0.006),
    }),
    [],
  )
  return (
    <group {...props}>
      <mesh geometry={g.base} material={m.alu} position={[0, LH / 2, 0]} castShadow receiveShadow />
      <mesh geometry={g.keys} material={m.keyMat} position={[0, LH + 0.0002, -0.032]} rotation-x={-Math.PI / 2} />
      <mesh geometry={g.pad} material={m.pad} position={[0, LH + 0.0002, 0.06]} rotation-x={-Math.PI / 2} />
      {/* lid hinged at the back edge; `open` is the angle from closed */}
      <group position={[0, LH, -LD / 2 + 0.003]} rotation-x={Math.PI / 2 - open}>
        <mesh geometry={g.lid} material={m.alu} position={[0, (LD - 0.006) / 2, -0.0028]} castShadow />
        <mesh geometry={g.bezel} material={m.bezel} position={[0, (LD - 0.006) / 2, 0.0001]} />
        <mesh geometry={g.screen} material={screen} position={[0, (LD - 0.006) / 2 + 0.004, 0.0004]} />
        <mesh geometry={g.screen} material={m.glass} position={[0, (LD - 0.006) / 2 + 0.004, 0.0008]} renderOrder={5} />
      </group>
      {glowOn && (
        <mesh material={m.glow} position={[0, 0.0015, 0.05]} rotation-x={-Math.PI / 2} renderOrder={4}>
          <planeGeometry args={[0.7, 0.45]} />
        </mesh>
      )}
    </group>
  )
}

// ------------------------------------------------------------------ phone (≈ 6.1")
const PW = 0.0716
const PH = 0.147
const PD = 0.0079
export function Phone({ urls, near, pick, ...props }: { urls: string[]; near: ChapterId[]; pick?: () => number } & JSX_Group) {
  const m = mats()
  const screen = useScreenMaterial(urls, near, pick)
  const g = useMemo(
    () => ({
      body: slab(PW, PH, 0.0105, PD),
      front: roundedPlane(PW - 0.0016, PH - 0.0016, 0.0098),
      screen: roundedPlane(PW - 0.0058, PH - 0.0058, 0.0085),
      island: roundedPlane(0.019, 0.0055, 0.00275),
      lens: new RoundedBoxGeometry(0.03, 0.03, 0.0016, 2, 0.006),
    }),
    [],
  )
  return (
    <group {...props}>
      <mesh geometry={g.body} material={m.titanium} castShadow />
      <mesh geometry={g.front} material={m.bezel} position={[0, 0, PD / 2 + 0.0001]} />
      <mesh geometry={g.screen} material={screen} position={[0, 0, PD / 2 + 0.0003]} />
      <mesh geometry={g.island} material={m.bezel} position={[0, PH / 2 - 0.011, PD / 2 + 0.0005]} />
      <mesh geometry={g.front} material={m.glass} position={[0, 0, PD / 2 + 0.0007]} renderOrder={5} />
      <mesh geometry={g.front} material={m.back} position={[0, 0, -PD / 2 - 0.0001]} rotation-y={Math.PI} />
      <mesh geometry={g.lens} material={m.aluDark} position={[PW / 2 - 0.02, PH / 2 - 0.02, -PD / 2 - 0.0008]} />
    </group>
  )
}

// ------------------------------------------------------------------ slim wall display / tablet (16:10)
export function Display({ urls, near, pick, width = 1.0, ...props }: { urls: string[]; near: ChapterId[]; pick?: () => number; width?: number } & JSX_Group) {
  const m = mats()
  const screen = useScreenMaterial(urls, near, pick)
  const h = width / 1.6
  const bz = width * 0.03
  const g = useMemo(
    () => ({
      body: slab(width + bz * 2, h + bz * 2, bz * 1.4, Math.max(0.008, width * 0.012)),
      front: roundedPlane(width + bz * 2 - 0.003, h + bz * 2 - 0.003, bz * 1.3),
      screen: roundedPlane(width, h, width * 0.004),
    }),
    [width, h, bz],
  )
  const d = Math.max(0.008, width * 0.012)
  return (
    <group {...props}>
      <mesh geometry={g.body} material={m.aluDark} />
      <mesh geometry={g.front} material={m.bezel} position={[0, 0, d / 2 + 0.0002]} />
      <mesh geometry={g.screen} material={screen} position={[0, 0, d / 2 + 0.0006]} />
      <mesh geometry={g.front} material={m.glass} position={[0, 0, d / 2 + 0.001]} renderOrder={5} />
    </group>
  )
}

type JSX_Group = { position?: [number, number, number]; rotation?: [number, number, number]; scale?: number | [number, number, number]; children?: ReactNode }
export type { BufferGeometry, Mesh }
