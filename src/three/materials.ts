import {
  AdditiveBlending,
  Color,
  DoubleSide,
  MeshBasicMaterial,
  MeshStandardMaterial,
  ShaderChunk,
  Vector2,
  type Material,
  type WebGLProgramParametersWithUniforms,
} from 'three'
import type { Textures } from './textures'
import { R8FX, U } from './timeOfDay'

type Shader = WebGLProgramParametersWithUniforms

/**
 * Specular anti-aliasing (Kaplanyan & Hoffman 2016, as in Filament): the screen-space variance of the
 * shading normal widens the GGX lobe. High-frequency normal maps (travertine, oak, paving) otherwise
 * alias into glints that crawl and sparkle as the camera moves - the shimmer seen while scrolling.
 */
if (!R8FX && !ShaderChunk.lights_physical_fragment.includes('specular AA')) {
  ShaderChunk.lights_physical_fragment = ShaderChunk.lights_physical_fragment.replace(
    'material.roughness += geometryRoughness;',
    `material.roughness += geometryRoughness;
{ // specular AA
  vec3 ndx = dFdx( normal ); vec3 ndy = dFdy( normal );
  float nVar = 0.25 * ( dot( ndx, ndx ) + dot( ndy, ndy ) );
  float kRough = min( 2.0 * nVar, 0.18 );
  float a = material.roughness * material.roughness;
  material.roughness = sqrt( sqrt( a * a + kRough ) );
}`,
  )
}

/** Window interior + glass + mullions, see `roomColor` */
const WINDOW_PARS_V = /* glsl */ `
attribute vec2 aWin; attribute float aSeed; attribute float aUnit; attribute vec2 aSize;
varying vec2 vWin; varying float vSeed; varying float vUnit; varying vec2 vSize; varying vec3 vWPos; varying vec3 vWN;
`
const WINDOW_PARS_F = /* glsl */ `
uniform float uTime; uniform float uLitRatio; uniform vec3 uDayAmb; uniform vec4 uActive[4]; uniform float uWinGain;
varying vec2 vWin; varying float vSeed; varying float vUnit; varying vec2 vSize; varying vec3 vWPos; varying vec3 vWN;
float hsh(float n){ return fract(sin(n*127.1+31.7)*43758.5453); }
vec3 roomColor(vec2 wuv, vec2 size, float seed, float lit, vec3 V, vec3 N){
  vec3 up = vec3(0.,1.,0.);
  vec3 R = normalize(cross(up, N));
  vec3 d = vec3(dot(V,R), dot(V,up), -dot(V,N));
  d.z = max(d.z, 0.06);
  float W = size.x; float H = size.y;
  float pad = 0.9;
  float D = 4.2 + seed*2.5;
  vec3 P = vec3(wuv.x*W, wuv.y*H, 0.);
  float tx = d.x > 0. ? (W + pad - P.x)/d.x : (-pad - P.x)/min(d.x,-1e-4);
  float ty = d.y > 0. ? (H - P.y)/d.y : (-P.y)/min(d.y,-1e-4);
  float tz = D / d.z;
  float tt = min(tz, min(tx, ty));
  vec3 h = P + d*tt;
  float s1 = hsh(seed*91.7); float s2 = hsh(seed*13.3); float s3 = hsh(seed*47.1);
  vec3 wall = mix(vec3(0.80,0.75,0.68), vec3(0.70,0.64,0.56), s1);
  vec3 alb;
  if (tt == tz) {
    alb = wall;
    float bx0 = W*(0.05+0.3*s2); float bx1 = bx0 + W*0.6;
    if (h.y < 0.95 && h.x > bx0 && h.x < bx1) alb = mix(vec3(0.40,0.34,0.28), vec3(0.58,0.52,0.45), s3);
    vec2 ad = abs(h.xy - vec2(W*(0.25+0.5*s3), 1.75)) - vec2(0.45, 0.32);
    if (max(ad.x,ad.y) < 0.) alb = mix(vec3(0.55,0.30,0.18), vec3(0.22,0.28,0.26), s1);
    // someone at home: a figure against the lit room in some apartments
    if (s2 > 0.6 && lit > 0.5) {
      vec2 q = h.xy - vec2(W*(0.22+0.56*s1), 0.0);
      float body = step(abs(q.x), 0.2 - q.y*0.035) * step(q.y, 1.42) * step(0.0, q.y);
      float head = step(length((q - vec2(0.0, 1.6)) * vec2(1.0, 0.85)), 0.115);
      alb = mix(alb, alb*0.22, max(body, head));
    }
  } else if (tt == tx) {
    alb = wall*0.9;
  } else if (d.y < 0.) {
    alb = vec3(0.40,0.28,0.18) * (0.86 + 0.14*step(0.5, fract(h.x*3.0)));
    if (abs(h.x - W*0.5) < W*0.36 && abs(h.z - D*0.55) < D*0.25) alb = mix(vec3(0.62,0.57,0.5), vec3(0.34,0.3,0.27), s2);
  } else {
    alb = vec3(0.86,0.83,0.78);
  }
  vec3 Lp = vec3(W*0.5, H - 0.1, D*0.5);
  float dl = length(h - Lp);
  float ceilL = 1.3/(1.0 + dl*dl*0.25);
  vec3 lampP = vec3(W*(0.1+0.8*s3), 1.25, D - 0.35);
  float lamp = 1.3/(1.0 + pow(length(h - lampP),2.)*2.2);
  vec3 warm = vec3(1.0, 0.58, 0.27);
  vec3 litC = alb * warm * (0.15 + ceilL + lamp);
  vec3 dayC = alb * uDayAmb * (0.5 + 0.5*(1.0 - h.z/D));
  vec3 col = mix(dayC, litC * uWinGain, lit);
  col *= exp(-tt*0.035);
  float cw = 0.1 + 0.22*s2;
  float curtain = clamp(step(wuv.x, cw) + step(1.0 - cw*0.7, wuv.x)*step(0.45, s1), 0., 1.);
  vec3 cc = mix(uDayAmb*0.95, warm*0.75*uWinGain, lit) * vec3(0.97,0.92,0.84);
  col = mix(col, cc, curtain*0.85);
  float blind = step(1.0 - (0.04 + 0.55*step(0.62,s3)*s1), wuv.y);
  col = mix(col, cc*0.8, blind*0.92);
  return col;
}
`

export function makeWindowMaterial() {
  const m = new MeshStandardMaterial({ color: new Color('#0b0f12'), roughness: 0.06, metalness: 0.0, envMapIntensity: 2.2 })
  m.onBeforeCompile = (sh: Shader) => {
    sh.uniforms.uTime = U.uTime
    sh.uniforms.uLitRatio = U.uLitRatio
    sh.uniforms.uDayAmb = U.uDayAmb
    sh.uniforms.uActive = U.uActive
    sh.uniforms.uWinGain = { value: 1.75 }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + WINDOW_PARS_V)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vWin = aWin; vSeed = aSeed; vUnit = aUnit; vSize = aSize;
        vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWN = normalize(mat3(modelMatrix) * objectNormal);`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + WINDOW_PARS_F)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 pm = vWin * vSize;
        float edgeD = min(min(pm.x, vSize.x - pm.x), min(pm.y, vSize.y - pm.y));
        float mpos = vSize.x * (0.5 + (step(0.66, vSeed) - step(vSeed, 0.2)) * 0.17);
        float isFrame = 1.0 - step(0.055, edgeD) * step(0.026, abs(pm.x - mpos)) * step(0.02, abs(pm.y - 2.45));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.062, 0.052), isFrame);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.42, isFrame);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.75, isFrame);')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float onStable = step(vSeed, uLitRatio);
          float k = hsh(vSeed*77.0 + floor(uTime*0.06 + vSeed*13.0));
          float onDyn = step(k, 0.16) * step(0.22, uLitRatio);
          float lit = max(onStable, onDyn);
          float act = 0.0;
          for (int i = 0; i < 4; i++) { act = max(act, uActive[i].y * (1.0 - step(0.5, abs(vUnit - uActive[i].x)))); }
          lit = max(lit, act);
          vec3 Vd = normalize(vWPos - cameraPosition);
          float cosT = abs(dot(Vd, vWN));
          float fr = 0.04 + 0.96 * pow(1.0 - cosT, 5.0);
          vec3 room = roomColor(vWin, vSize, vSeed, lit, Vd, vWN);
          totalEmissiveRadiance += room * (1.0 - min(1.0, fr * 2.2)) * (1.0 - isFrame);
          totalEmissiveRadiance += vec3(1.0, 0.36, 0.06) * act * 3.0 * isFrame;
        }`,
      )
  }
  m.customProgramCacheKey = () => 'window-interior-v2'
  return m
}

/** Travertine with night up-lighting and the warm spill of the core slot */
function addStoneNight(m: MeshStandardMaterial, key: string, joints = true) {
  m.onBeforeCompile = (sh: Shader) => {
    sh.uniforms.uNight = U.uNight
    sh.uniforms.uCoreBoost = U.uCoreBoost
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
varying vec3 vWPosS; varying vec3 vWNrmS;`)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vWPosS = (modelMatrix * vec4(transformed, 1.0)).xyz;
vWNrmS = normalize(mat3(modelMatrix) * objectNormal);`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWPosS; varying vec3 vWNrmS; uniform float uNight; uniform float uCoreBoost;
        float stH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        ${
          joints
            ? `{
          // travertine cladding: staggered 1.5 x 0.75 m panels, hairline joints, per-panel tone
          vec3 an = abs(vWNrmS);
          vec2 pp = an.x > 0.5 ? vWPosS.zy : (an.y > 0.5 ? vWPosS.xz : vWPosS.xy);
          // large-format panels in stack bond (1.5 x 1.05 m)
          vec2 PS = vec2(1.5, 1.05);
          vec2 c = pp / PS;
          float row = floor(c.y);
          vec2 id = vec2(floor(c.x), row) + (an.x > 0.5 ? vec2(31.0, 7.0) : vec2(0.0));
          vec2 f = fract(c);
          vec2 dd = min(f, 1.0 - f) * PS;
          vec2 fw = max(fwidth(pp), vec2(1e-4));
          float w = 0.005;
          float jx = (1.0 - smoothstep(w, w + fw.x * 1.2, dd.x)) * clamp(3.0 * w / fw.x, 0.0, 1.0);
          float jy = (1.0 - smoothstep(w, w + fw.y * 1.2, dd.y)) * clamp(3.0 * w / fw.y, 0.0, 1.0);
          float joint = max(jx, jy);
          float v = stH(id);
          float v2 = stH(id + 17.3);
          vec3 tone = mix(vec3(1.035, 1.0, 0.955), vec3(0.955, 0.965, 0.985), v2);
          diffuseColor.rgb *= (0.9 + 0.16 * v) * tone;
          // cream travertine: pull the warm cast of the texture toward a pale limestone
          float lumS = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          diffuseColor.rgb = mix(vec3(lumS), diffuseColor.rgb, 0.75) * vec3(1.03, 1.015, 0.98);
          diffuseColor.rgb *= 1.0 - 0.42 * joint;
        }`
            : ''
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float yUp = max(vWPosS.y, 0.0);
          vec3 up = vec3(1.0, 0.6, 0.3) * exp(-yUp / 4.5) * 0.55;
          float slot = exp(-abs(abs(vWPosS.x) - 2.5) * 1.4) * step(6.8, vWPosS.z) * step(7.0, vWPosS.y) * step(vWPosS.y, 57.0);
          up += vec3(1.0, 0.42, 0.1) * slot * (0.35 + 0.5 * uCoreBoost);
          float facade = step(8.8, vWPosS.z) * step(6.5, vWPosS.y);
          float sideF = step(14.4, abs(vWPosS.x)) * step(6.5, vWPosS.y);
          // warm spill from lit interiors and balcony downlights keeps the travertine readable at night
          float band = 0.75 + 0.25 * smoothstep(0.0, 1.2, mod(vWPosS.y - 7.0, 3.5));
          up += vec3(1.0, 0.72, 0.46) * (facade * 0.17 + sideF * 0.08) * band;
          totalEmissiveRadiance += up * diffuseColor.rgb * uNight;
        }`,
      )
  }
  m.customProgramCacheKey = () => key
}

/**
 * Breaks visible tiling on floors and joinery: a world-space macro tone (two octaves of value noise
 * at metre scale) plus a faint roughness drift, so repeated texture cells never line up.
 */
function addMacro(m: MeshStandardMaterial, key: string, scale = 3.0, amount = 0.12, storeyAO = false) {
  m.onBeforeCompile = (sh: Shader) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPosM;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWPosM = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWPosM;
        float mH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float mN(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mH(i), mH(i + vec2(1.0, 0.0)), f.x), mix(mH(i + vec2(0.0, 1.0)), mH(i + vec2(1.0, 1.0)), f.x), f.y); }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec2 mq = (vWPosM.xz + vWPosM.y * 0.37) / ${scale.toFixed(2)};
        float macro = mN(mq) * 0.65 + mN(mq * 3.1 + 7.0) * 0.35;
        diffuseColor.rgb *= 1.0 - ${amount.toFixed(3)} * 0.5 + ${amount.toFixed(3)} * macro;
        ${
          storeyAO
            ? `{
          // soft occlusion where walls meet the floor and the ceiling of each storey (above the lobby)
          float fr = fract((vWPosM.y - 7.0) / 3.5) * 3.5;
          float ao = step(7.0, vWPosM.y) * (smoothstep(0.4, 0.0, fr) * 0.18 + smoothstep(2.6, 3.0, fr) * 0.14);
          diffuseColor.rgb *= 1.0 - ao;
        }`
            : ''
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * (0.9 + 0.2 * macro), 0.04, 1.0);`,
      )
  }
  m.customProgramCacheKey = () => key
}

/** gentle wind for foliage (instanced) */
function addWind(m: MeshStandardMaterial, amp: number, base: number, key: string) {
  m.onBeforeCompile = (sh: Shader) => {
    sh.uniforms.uTime = U.uTime
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      {
        float ph = 0.0;
        #ifdef USE_INSTANCING
          ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.21;
        #endif
        float hf = max(position.y - ${base.toFixed(2)}, 0.0);
        transformed.x += sin(uTime * 1.3 + ph + position.x * 0.6) * ${amp.toFixed(3)} * hf;
        transformed.z += cos(uTime * 1.05 + ph * 1.3 + position.z * 0.6) * ${amp.toFixed(3)} * hf * 0.7;
        transformed.y += sin(uTime * 2.1 + ph + position.x * 2.0) * ${amp.toFixed(3)} * hf * 0.25;
      }`,
    )
  }
  m.customProgramCacheKey = () => key
}

export interface Mats {
  stone: MeshStandardMaterial
  stoneInt: MeshStandardMaterial
  floorPolished: MeshStandardMaterial
  paving: MeshStandardMaterial
  oak: MeshStandardMaterial
  oakInt: MeshStandardMaterial
  soffit: MeshStandardMaterial
  bronze: MeshStandardMaterial
  darkMetal: MeshStandardMaterial
  brushed: MeshStandardMaterial
  window: MeshStandardMaterial
  glass: MeshStandardMaterial
  railGlass: MeshStandardMaterial
  slotGlass: MeshStandardMaterial
  plaster: MeshStandardMaterial
  linen: MeshStandardMaterial
  sofa: MeshStandardMaterial
  ink: MeshStandardMaterial
  concrete: MeshStandardMaterial
  concreteFloor: MeshStandardMaterial
  sand: MeshStandardMaterial
  gravel: MeshStandardMaterial
  asphalt: MeshStandardMaterial
  leaves: MeshStandardMaterial
  olive: MeshStandardMaterial
  frond: MeshStandardMaterial
  grass: MeshStandardMaterial
  trunk: MeshStandardMaterial
  rock: MeshStandardMaterial
  city: MeshStandardMaterial
  warmLight: MeshBasicMaterial
  coolLight: MeshBasicMaterial
  orange: MeshBasicMaterial
  orangeSoft: MeshBasicMaterial
  logoBrass: MeshStandardMaterial
  white: MeshStandardMaterial
  screenOff: MeshStandardMaterial
  paper: MeshStandardMaterial
  plantPot: MeshStandardMaterial
}

let cache: Mats | null = null

export function getMats(t: Textures): Mats {
  if (cache) return cache
  const n = (s: number) => new Vector2(s, s)

  const stone = new MeshStandardMaterial({
    map: t.travColor,
    normalMap: t.travNormal,
    normalScale: n(0.7),
    roughnessMap: t.travRough,
    roughness: 1.0,
    color: '#f7f1e8',
    envMapIntensity: 0.85,
  })
  addStoneNight(stone, 'stone-night-v3')
  const stoneInt = new MeshStandardMaterial({ map: t.travColor, normalMap: t.travNormal, normalScale: n(0.6), roughnessMap: t.travRough, roughness: 0.85, envMapIntensity: 0.45, color: '#fff8ef' })
  const floorPolished = new MeshStandardMaterial({ map: t.paveColor, normalMap: t.paveNormal, normalScale: n(0.25), roughness: 0.22, envMapIntensity: 0.7, color: '#f4ece0' })
  const paving = new MeshStandardMaterial({ map: t.paveColor, normalMap: t.paveNormal, normalScale: n(0.8), roughnessMap: t.paveRough, roughness: 1, color: '#efe3d0' })
  const oak = new MeshStandardMaterial({ map: t.oakColor, normalMap: t.oakNormal, normalScale: n(0.5), roughness: 0.55, color: '#e8d2b8' })
  const oakInt = new MeshStandardMaterial({ map: t.oakColor, normalMap: t.oakNormal, normalScale: n(0.4), roughness: 0.48, envMapIntensity: 0.45, color: '#ead6bf' })
  addMacro(floorPolished, 'macro-floorP', 4.0, 0.1)
  addMacro(paving, 'macro-paving', 6.0, 0.14)
  addMacro(oak, 'macro-oak', 2.5, 0.12)
  addMacro(oakInt, 'macro-oakInt', 2.5, 0.1)
  const soffit = new MeshStandardMaterial({ map: t.oakColor, normalMap: t.oakNormal, roughness: 0.6, color: '#b8977d', emissive: new Color('#ffb070'), emissiveMap: t.oakColor, emissiveIntensity: 0 })
  const bronze = new MeshStandardMaterial({ color: '#4a3a2c', metalness: 0.85, roughness: 0.38 })
  const darkMetal = new MeshStandardMaterial({ color: '#1d1c1b', metalness: 0.6, roughness: 0.42 })
  const brushed = new MeshStandardMaterial({ color: '#b9b4ad', metalness: 0.9, roughness: 0.32, envMapIntensity: 0.7 })
  const window = makeWindowMaterial()
  const glass = new MeshStandardMaterial({ color: '#7f8f8c', metalness: 0.1, roughness: 0.1, transparent: true, opacity: 0.16, envMapIntensity: 2.0, depthWrite: false, side: DoubleSide })
  const railGlass = new MeshStandardMaterial({ color: '#9fb2ac', metalness: 0.1, roughness: 0.1, transparent: true, opacity: 0.22, envMapIntensity: 1.6, depthWrite: false, side: DoubleSide })
  const slotGlass = new MeshStandardMaterial({ color: '#141a1d', metalness: 0.2, roughness: 0.08, envMapIntensity: 1.8 })
  const plaster = new MeshStandardMaterial({ color: '#e3d8c8', roughness: 0.92, normalMap: t.concNormal, normalScale: n(0.12), envMapIntensity: 0.4 })
  // limewash plaster: mottled tone, corners darkened like real bounce light would leave them
  addMacro(plaster, 'macro-plaster', 1.4, 0.09, true)
  const linen = new MeshStandardMaterial({ map: t.linenColor, normalMap: t.linenNormal, normalScale: n(0.6), roughness: 0.95, envMapIntensity: 0.4, color: '#fffaf2' })
  const sofa = new MeshStandardMaterial({ map: t.linenColor, normalMap: t.linenNormal, normalScale: n(0.8), roughness: 0.95, envMapIntensity: 0.35, color: '#b7a58c' })
  const ink = new MeshStandardMaterial({ color: '#2a2622', roughness: 0.7, envMapIntensity: 0.4 })
  const concrete = new MeshStandardMaterial({ map: t.concColor, normalMap: t.concNormal, normalScale: n(0.5), roughness: 0.9, envMapIntensity: 0.35, color: '#e4e0da' })
  const concreteFloor = new MeshStandardMaterial({ map: t.concColor, normalMap: t.concNormal, normalScale: n(0.3), roughness: 0.35, envMapIntensity: 0.45, color: '#cfcac2' })
  const sand = new MeshStandardMaterial({ map: t.sandColor, normalMap: t.sandNormal, normalScale: n(0.8), roughness: 0.96, color: '#dacbbb' })
  // planted beds: a dense dusty-green ground cover under the shrubs (read as garden, not bare dirt, from the air)
  const gravel = new MeshStandardMaterial({ map: t.sandColor, normalMap: t.sandNormal, normalScale: n(1.0), roughness: 1, color: '#6b7346' })
  const asphalt = new MeshStandardMaterial({ map: t.asphalt, roughness: 0.92, color: '#8a8580' })

  const leaves = new MeshStandardMaterial({ map: t.leaves, alphaTest: 0.45, alphaToCoverage: !R8FX, side: DoubleSide, roughness: 0.8, color: '#e8eedd' })
  addWind(leaves, 0.025, 0.2, 'wind-leaves')
  const olive = new MeshStandardMaterial({ map: t.olive, alphaTest: 0.45, alphaToCoverage: !R8FX, side: DoubleSide, roughness: 0.8, color: '#f2f4ea' })
  addWind(olive, 0.02, 0.8, 'wind-olive')
  const frond = new MeshStandardMaterial({ map: t.frond, alphaTest: 0.4, alphaToCoverage: !R8FX, side: DoubleSide, roughness: 0.75, color: '#f4f6ea' })
  addWind(frond, 0.012, 4.0, 'wind-frond')
  const grass = new MeshStandardMaterial({ map: t.grass, alphaTest: 0.4, alphaToCoverage: !R8FX, side: DoubleSide, roughness: 0.9, color: '#d9dcc2' })
  addWind(grass, 0.08, 0.05, 'wind-grass')
  const trunk = new MeshStandardMaterial({ map: t.trunk, normalMap: t.trunkNormal, normalScale: n(1.1), roughness: 0.95, color: '#f2e6d8' })
  const rock = new MeshStandardMaterial({ map: t.travColor, normalMap: t.sandNormal, normalScale: n(1.5), roughness: 0.95, color: '#c9b49a', flatShading: true })

  const city = new MeshStandardMaterial({ map: t.cityColor, emissiveMap: t.cityEmissive, emissive: new Color('#ffffff'), emissiveIntensity: 0, roughness: 0.85, color: '#efe2cf' })

  const warmLight = new MeshBasicMaterial({ color: new Color('#ffd7a8').multiplyScalar(3.2), toneMapped: false })
  const coolLight = new MeshBasicMaterial({ color: new Color('#f4f7ff').multiplyScalar(2.6), toneMapped: false })
  const orange = new MeshBasicMaterial({ color: new Color('#F8741B').multiplyScalar(3.0), toneMapped: false })
  const orangeSoft = new MeshBasicMaterial({ color: new Color('#F8741B').multiplyScalar(2.0), toneMapped: false, transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false })
  const logoBrass = new MeshStandardMaterial({ map: t.logo, transparent: true, color: '#c9a46a', metalness: 0.9, roughness: 0.3, alphaTest: 0.2 })
  const white = new MeshStandardMaterial({ color: '#f3f1ec', roughness: 0.6, envMapIntensity: 0.5 })
  const screenOff = new MeshStandardMaterial({ color: '#0c0c0d', roughness: 0.15, metalness: 0.3 })
  const paper = new MeshStandardMaterial({ color: '#fbfaf6', roughness: 0.9, envMapIntensity: 0.5 })
  const plantPot = new MeshStandardMaterial({ color: '#8b7a66', roughness: 0.85, map: t.concColor })

  cache = {
    stone, stoneInt, floorPolished, paving, oak, oakInt, soffit, bronze, darkMetal, brushed, window, glass, railGlass, slotGlass,
    plaster, linen, sofa, ink, concrete, concreteFloor, sand, gravel, asphalt, leaves, olive, frond, grass, trunk, rock, city,
    warmLight, coolLight, orange, orangeSoft, logoBrass, white, screenOff, paper, plantPot,
  }
  return cache
}

export const disposeMaterial = (m: Material) => m.dispose()
