/** DOM nodes for each label, filled by <LabelLayer/> (outside the canvas) */
export interface LabelNodes {
  pill: HTMLDivElement
  dot: HTMLDivElement | null
  line: SVGLineElement | null
  shown: boolean
}
export const labelRegistry = new Map<string, LabelNodes>()

