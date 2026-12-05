import { t } from '../core/i18n'
import { state, useStore } from '../core/store'
import { labelRegistry } from '../three/labelRegistry'
import { LABELS } from '../three/labelDefs'
import { Card, Logo } from './Cards'
import { Icon, iconFor } from './icons'

/* (loaded with the 3D chunk: the label anchors are three.js vectors, kept out of the first-paint bundle) */
/** DOM pills for the in-world labels; positions are written by <LabelProjector/> */
export default function LabelLayer() {
  useStore(() => state.lang)
  const defs = state.mobile ? LABELS.filter((l) => l.mobile) : LABELS
  return (
    <div className="labels" aria-hidden="true">
      <svg className="labels__lines" width="100%" height="100%">
        {defs
          .filter((d) => d.line)
          .map((d) => (
            <line
              key={d.id}
              ref={(el) => {
                const n = labelRegistry.get(d.id)
                if (n) n.line = el
                else if (el) labelRegistry.set(d.id, { pill: null as never, dot: null, line: el, shown: true })
              }}
            />
          ))}
      </svg>
      {defs.map((d) => (
        <div key={d.id}>
          {d.line && (
            <div
              className="lbl-dot"
              ref={(el) => {
                const n = labelRegistry.get(d.id)
                if (n) n.dot = el
              }}
            />
          )}
          <div
            className={`lbl lbl--${d.variant}`}
            ref={(el) => {
              if (!el) return
              const n = labelRegistry.get(d.id)
              if (n) {
                n.pill = el
                n.shown = true
              } else labelRegistry.set(d.id, { pill: el, dot: null, line: null, shown: true })
            }}
          >
            {d.card ? (
              <span className="lbl__in lbl__in--card">
                <Card kind={d.card} />
              </span>
            ) : d.logo && d.raw ? (
              <span className="lbl__in lbl__in--logo">
                <Logo k={d.logo} ch={[d.ch ?? 'hero']} />
              </span>
            ) : (
              <RichLabel d={d} />
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

const split = (text: string): [string, string] => {
  const i = text.indexOf(' · ')
  if (i > 0) return [text.slice(0, i), text.slice(i + 3)]
  const a = text.indexOf(' ↑ ')
  if (a > 0) return [text.slice(0, a), text.slice(a + 1)]
  return [text, '']
}

/**
 * In-world labels as small product cards: a line icon (or the channel's logo) in a tinted tile, the
 * event as a title and a quiet status line under it; nodes and tags as compact icon chips.
 */
function RichLabel({ d }: { d: (typeof LABELS)[number] }) {
  const text = d.raw ? d.key : t(d.key)
  const v = d.variant
  const ic = iconFor(d.key)
  if (v === 'node' || v === 'tag')
    return (
      <span className={`lbl__in lbl__in--chip${v === 'node' ? ' is-node' : ''}`}>
        <Icon name={ic} size={14} />
        <span>{text}</span>
      </span>
    )
  const [a, b] = split(text)
  if (v === 'kpi')
    return (
      <span className="lbl__in lbl__in--card2 is-kpi">
        <span className="lbl__ic">
          <Icon name={ic} />
        </span>
        <span className="lbl__tx">
          <small>{a}</small>
          <b>{b || a}</b>
        </span>
      </span>
    )
  const meta = v === 'event' ? (b ? `${b} · ${t('l.now')}` : t('l.now')) : v === 'insight' ? t('l.ai') : b
  return (
    <span className={`lbl__in lbl__in--card2 is-${v}`}>
      <span className={`lbl__ic${d.logo ? ' lbl__ic--logo' : ''}`}>{d.logo ? <Logo k={d.logo} ch={[d.ch ?? 'hero']} /> : <Icon name={ic} />}</span>
      <span className="lbl__tx">
        <b>{a}</b>
        {meta && <small>{meta}</small>}
      </span>
    </span>
  )
}

