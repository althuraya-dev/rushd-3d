import { useMemo } from 'react'
import { Effect } from 'postprocessing'

/** a gentle photographic S-curve on the tone-mapped image: deeper shadows, livelier mid-tones,
 *  highlights untouched (safe on any input: clamped to the displayable range first) */
const FRAG = /* glsl */ `
uniform float amount;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = clamp(inputColor.rgb, 0.0, 1.0);
  vec3 s = c * c * (3.0 - 2.0 * c);
  outputColor = vec4(mix(c, s, amount), inputColor.a);
}
`
class GradeEffect extends Effect {
  constructor(amount: number) {
    super('GradeEffect', FRAG, { uniforms: new Map([['amount', { value: amount }]]) as never })
  }
}

export function Grade({ amount = 0.2 }: { amount?: number }) {
  const fx = useMemo(() => new GradeEffect(amount), [amount])
  return <primitive object={fx} dispose={null} />
}
