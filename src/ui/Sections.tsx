import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CH, CHAPTERS, type ChapterId } from '../core/chapters'
import { LINKS, useT } from '../core/i18n'
import { state, useStore } from '../core/store'
import { journeyStep } from '../three/story'
import { arDigits } from '../core/math'
import { Card, PayLogos, type CardKind } from './Cards'
import { useNear } from './lazy'
import { ProductShowcase } from './Product'
import { ScreenPeek, ServiceTiles } from './Screens'
import { scrollToChapter } from './ScrollDriver'
import { BRAND, BRAND_NAME, type BrandKey } from './lazy'
import { Icon, type IconName } from './icons'
import { Logo } from './Cards'
import { PhoneMoment, PhoneSteps } from './Phone'
import { local } from '../core/chapters'

/** Empty scroll spacers: their heights define the length of each part of the journey */
export function ScrollSpacers() {
  return (
    <main className="spacers" aria-hidden="false">
      {CHAPTERS.map((c) => (
        <section key={c.id} id={c.id} className="spacer" style={{ height: `${c.vh}vh` }} aria-labelledby={`h-${c.id}`} />
      ))}
    </main>
  )
}

function Panel({ id, pos = 'side', children, wide = false, product = false, aside }: { id: ChapterId; pos?: 'side' | 'center' | 'bottom'; children: ReactNode; wide?: boolean; product?: boolean; aside?: ReactNode }) {
  const theme = CHAPTERS[CH[id]].theme
  return (
    <div className={`panel panel--${pos}${wide ? ' panel--wide' : ''}${product ? ' panel--product' : ''}`} data-panel={CH[id]} data-tone={theme}>
      <div className="panel__scrim" />
      {aside}
      <div className="panel__inner">{children}</div>
    </div>
  )
}

/** without the live world the in-world cards sit in the copy column */
function StillCard({ kind }: { kind: CardKind }) {
  if (!state.fallback) return null
  return (
    <div className="still-card">
      <Card kind={kind} />
    </div>
  )
}

function Eyebrow({ k }: { k: string }) {
  const t = useT()
  return (
    <p className="eyebrow">
      <span className="eyebrow__mark" />
      {t(k)}
    </p>
  )
}

function CTA({ secondaryKey = 'cta.demo', secondaryHref = LINKS.demo }: { secondaryKey?: string; secondaryHref?: string }) {
  const t = useT()
  return (
    <div className="ctas">
      <a className="btn btn--primary" href={LINKS.trial} target="_blank" rel="noreferrer">
        {t('cta.trial')}
      </a>
      <a className="btn btn--ghost" href={secondaryHref} target="_blank" rel="noreferrer">
        {t(secondaryKey)}
      </a>
    </div>
  )
}


/** The reservation lifecycle as a quiet timeline (access + unit chapters) */
function JourneyTimeline() {
  const t = useT()
  const ref = useRef<HTMLOListElement>(null)
  const [step, setStep] = useState(-1)
  useEffect(() => {
    let raf = 0
    let last = -2
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const st = journeyStep(state.s)
      if (st !== last) {
        last = st
        setStep(st)
      }
    }
    loop()
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <div className={`journey${step >= 0 ? ' is-on' : ''}`} aria-hidden={step < 0}>
      <ol ref={ref} className="journey__list">
        {Array.from({ length: 10 }).map((_, i) => (
          <li key={i} className={i < step ? 'done' : i === step ? 'now' : ''}>
            <span className="journey__dot" />
            <span className="journey__label">{t(`journey.${i + 1}`)}</span>
          </li>
        ))}
      </ol>
      <p className="journey__current">
        <span>{step >= 0 ? (state.lang === 'ar' ? `${arDigits(step + 1)} / ${arDigits(10)}` : `${step + 1} / 10`) : ''}</span>
        {step >= 0 ? t(`journey.${step + 1}`) : ''}
      </p>
    </div>
  )
}

type Go = { k: string; href?: string; to?: ChapterId }

/** A chapter's own call to action: one clear primary, one quieter alternative */
function Act({ a, b }: { a: Go; b?: Go }) {
  const t = useT()
  const one = (g: Go, cls: string) =>
    g.to ? (
      <button key={g.k} type="button" className={cls} onClick={() => scrollToChapter(g.to!)}>
        {t(g.k)}
        <span className="btn__arrow" aria-hidden="true" />
      </button>
    ) : (
      <a key={g.k} className={cls} href={g.href} target={g.href?.startsWith('mailto') ? undefined : '_blank'} rel="noreferrer">
        {t(g.k)}
      </a>
    )
  return (
    <div className="ctas ctas--act">
      {one(a, 'btn btn--primary')}
      {b && one(b, 'btn btn--ghost')}
    </div>
  )
}

/** "the problem → with Rushd" in one compact pair, anchoring each service to the pain it removes */
function PainFix({ id }: { id: ChapterId }) {
  const t = useT()
  return (
    <dl className="pf2">
      <div className="pf2__p">
        <dt>{t('pf.before')}</dt>
        <dd>{t(`pf.${id}.p`)}</dd>
      </div>
      <div className="pf2__f">
        <dt>
          <Icon name="checkCircle" size={14} stroke={1.9} />
          {t('pf.after')}
        </dt>
        <dd>{t(`pf.${id}.f`)}</dd>
      </div>
    </dl>
  )
}

/** true while the chapter's local progress is past `at` (for in-panel state changes) */
function usePast(id: ChapterId, at: number) {
  const [v, setV] = useState(false)
  useEffect(() => {
    let raf = 0
    let last = false
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const n = local(state.s, id) >= at
      if (n !== last) {
        last = n
        setV(n)
      }
    }
    loop()
    return () => cancelAnimationFrame(raf)
  }, [id, at])
  return v
}

/** the official pains, then the order Rushd brings */
function Problem() {
  const t = useT()
  const solved = usePast('problem', 0.56)
  return (
    <div className={`problem${solved ? ' is-solved' : ''}`}>
      <ul className="pains">
        {[1, 2, 3, 4].map((i) => (
          <li key={i}>
            <b>{t(`problem.s${i}`)}</b>
            <span>{t(`problem.p${i}`)}</span>
          </li>
        ))}
      </ul>
      <div className="solved">
        <p className="solved__title">
          <img src="/rushd-logo.svg" alt="" width={44} height={17} />
          {t('problem.with')}
        </p>
        <ul>
          {[1, 2, 3].map((i) => (
            <li key={i}>
              <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <path d="M3 8.5l3.2 3L13 4.5" />
              </svg>
              {t(`problem.c${i}`)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

const PLATFORMS: BrandKey[] = ['airbnb', 'booking', 'expedia', 'agoda', 'vrbo', 'gathern']

/** what Rushd is connected to: booking platforms (real marks) and government bodies (plain text marks) */
function Integrations() {
  const t = useT()
  const near = useNear(['network'], 1)
  return (
    <div className="integ">
      <div className="integ__row">
        <p className="integ__k">{t('int.platforms')}</p>
        <ul className="integ__logos">
          {PLATFORMS.map((k) => (
            <li key={k}>
              <img src={near ? BRAND[k] : undefined} alt={BRAND_NAME[k]} className={`logo logo--${k}`} decoding="async" />
            </li>
          ))}
        </ul>
      </div>
      <div className="integ__row">
        <p className="integ__k">{t('int.gov')}</p>
        <ul className="integ__gov">
          {['zatca', 'tourism', 'shomoos'].map((k) =>
            k === 'zatca' ? (
              <li key={k} className="integ__zatca">
                <img src={near ? BRAND.zatca : undefined} alt={BRAND_NAME.zatca} className="logo logo--zatca" width={572} height={134} decoding="async" />
                <span>{t('int.zatcaS')}</span>
              </li>
            ) : k === 'tourism' ? (
              <li key={k} className="integ__mot">
                <img src={near ? BRAND.tourism : undefined} alt={BRAND_NAME.tourism} className="logo logo--tourism" decoding="async" />
                <span>{t('int.tourism')}</span>
              </li>
            ) : (
              <li key={k}>
                <b>{t(`int.${k}`)}</b>
                <span>{t(`int.${k}S`)}</span>
              </li>
            ),
          )}
          <li>
            <b>TTLock</b>
            <span>{t('int.locks')}</span>
          </li>
        </ul>
      </div>
    </div>
  )
}

const HERO_SVC: [string, ChapterId, IconName][] = [
  ['hero.svc1', 'channels', 'layers'],
  ['hero.svc2', 'access', 'key'],
  ['hero.svc3', 'unit', 'broom'],
  ['hero.svc4', 'money', 'receipt'],
  ['hero.svc5', 'network', 'building'],
]

function HeroServices() {
  const t = useT()
  return (
    <ul className="herosvc">
      {HERO_SVC.map(([k, to, ic]) => (
        <li key={k}>
          <button type="button" onClick={() => scrollToChapter(to)}>
            <span className="herosvc__ic">
              <Icon name={ic} size={15} />
            </span>
            {t(k)}
          </button>
        </li>
      ))}
    </ul>
  )
}

function ApprovalQueue() {
  const t = useT()
  return (
    <div className="queue">
      <p className="queue__title">
        <span className="queue__bell">
          <Icon name="bell" size={14} />
        </span>
        {t('night.queue')}
        <span className="queue__count">{t('queue.count')}</span>
      </p>
      <ul>
        {['night.q1', 'night.q2', 'night.q3'].map((k) => {
          const [head, body] = t(k).split(' — ')
          return (
            <li key={k}>
              <div>
                <strong>{head}</strong>
                <span>{body}</span>
              </div>
              <button type="button" className="queue__btn" tabIndex={-1}>
                {t('night.approve')}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Faq() {
  const t = useT()
  const [open, setOpen] = useState(0)
  return (
    <div className="faq">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <div key={i} className={`faq__item${open === i ? ' is-open' : ''}`}>
          <button type="button" className="faq__q" aria-expanded={open === i} onClick={() => setOpen(open === i ? 0 : i)}>
            <span>{t(`faq.q${i}`)}</span>
            <span className="faq__icon" aria-hidden="true" />
          </button>
          <div className="faq__a" role="region">
            <p>{t(`faq.a${i}`)}</p>
          </div>
        </div>
      ))}
    </div>
  )
}

const PARTNERS = [
  ['the-garage', 'The Garage'],
  ['code', 'CODE'],
  ['mvplab', 'NTDP MVP Lab'],
  ['jada', 'Jada'],
  ['plugandplay', 'Plug and Play'],
  ['alinmapay', 'Alinma Pay'],
  ['alinmabank', 'Alinma Bank'],
  ['falak', 'Falak'],
]

/** Real partners behind Rushd, monochrome, as on rushd.tech */
function Partners() {
  const t = useT()
  const near = useNear(['faq', 'final'], 1)
  return (
    <div className="trust">
      <p className="trust__kicker">
        {t('trust.kicker')} <span>{t('trust.sub')}</span>
      </p>
      <ul className="trust__logos">
        {PARTNERS.map(([k, n]) => (
          <li key={k}>
            <img src={near ? `/brands/partners-sm/${k}-w.png` : undefined} alt={n} decoding="async" />
          </li>
        ))}
      </ul>
    </div>
  )
}

const AUD_ICONS = [
  'M3 11l9-7 9 7v9H3zM9 20v-6h6v6',
  'M4 21V5h7v16M11 9h9v12M7 9h1M7 13h1M7 17h1M15 13h1M15 17h1',
  'M3 21h18M6 21v-7l6-4 6 4v7M12 6V3M9 4.5l3-1.5 3 1.5',
]

/** who Rushd is for (official copy), three compact rows */
function Audience() {
  const t = useT()
  return (
    <ul className="aud">
      {[1, 2, 3].map((i) => (
        <li key={i}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={AUD_ICONS[i - 1]} />
          </svg>
          <div>
            <strong>{t(`aud.t${i}`)}</strong>
            <span>{t(`aud.b${i}`)}</span>
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Rushd Champions: the referral programme in three steps */
function ChampionSteps() {
  const t = useT()
  const n = (i: number) => (state.lang === 'ar' ? arDigits(i) : String(i))
  return (
    <ol className="champ">
      {[1, 2, 3].map((i) => (
        <li key={i}>
          <span className="champ__n">{n(i)}</span>
          <strong>{t(`champ.s${i}t`)}</strong>
          <span>{t(`champ.s${i}b`)}</span>
        </li>
      ))}
    </ol>
  )
}

export function Panels() {
  const t = useT()
  useStore(() => state.lang)
  return (
    <div className="panels">
      <Panel id="hero">
        <p className="tagline">{t('hero.kicker')}</p>
        <h1 id="h-hero" className="display">
          <span>{t('hero.title1')}</span>
          <span>{t('hero.title2')}</span>
        </h1>
        <p className="lede">{t('hero.sub')}</p>
        <HeroServices />
        <CTA />
        <p className="note note--assure">
          <span>
            <Icon name="cardOff" size={15} />
            {t('hero.note1')}
          </span>
          <span>
            <Icon name="clock" size={15} />
            {t('hero.note2')}
          </span>
        </p>
      </Panel>

      <Panel id="problem" product>
        <Eyebrow k="problem.eyebrow" />
        <h2 id="h-problem" className="title">{t('problem.title')}</h2>
        <p className="lede">{t('problem.sub')}</p>
        <Problem />
        <Act a={{ k: 'cta.trial', href: LINKS.trial }} b={{ k: 'cta.seeHow', to: 'channels' }} />
      </Panel>

      <Panel id="audience">
        <Eyebrow k="aud.eyebrow" />
        <h2 id="h-audience" className="title">{t('aud.title')}</h2>
        <Audience />
        <Act a={{ k: 'cta.trial', href: LINKS.trial }} b={{ k: 'cta.seeHow', to: 'channels' }} />
      </Panel>

      <Panel id="channels" product>
        <Eyebrow k="channels.eyebrow" />
        <h2 id="h-channels" className="title">{t('channels.title')}</h2>
        <p className="lede">{t('channels.sub')}</p>
        <PainFix id="channels" />
        <ScreenPeek id="channels" />
        <StillCard kind="booking" />
        <Act a={{ k: 'cta.connect', href: LINKS.trial }} b={{ k: 'cta.demo', href: LINKS.demo }} />
      </Panel>

      <Panel id="access" product>
        <Eyebrow k="access.eyebrow" />
        <h2 id="h-access" className="title">{t('access.title')}</h2>
        <p className="lede">{t('access.sub')}</p>
        <PainFix id="access" />
        <ScreenPeek id="access" />
        <StillCard kind="code" />
        <Act a={{ k: 'cta.trial', href: LINKS.trial }} b={{ k: 'cta.journey', to: 'unit' }} />
      </Panel>

      <Panel id="unit" product>
        <Eyebrow k="unit.eyebrow" />
        <h2 id="h-unit" className="title">{t('unit.title')}</h2>
        <p className="lede">{t('unit.sub')}</p>
        <PainFix id="unit" />
        <ScreenPeek id="unit" />
        <Act a={{ k: 'cta.trial', href: LINKS.trial }} b={{ k: 'cta.market', href: LINKS.marketplace }} />
      </Panel>

      <Panel id="night">
        <Eyebrow k="night.eyebrow" />
        <h2 id="h-night" className="title">{t('night.title')}</h2>
        <p className="lede">{t('night.sub')}</p>
        <PainFix id="night" />
        <ApprovalQueue />
        <Act a={{ k: 'cta.demo', href: LINKS.demo }} b={{ k: 'cta.trial', href: LINKS.trial }} />
      </Panel>

      <Panel id="mobile" aside={<PhoneMoment />}>
        <Eyebrow k="mob.eyebrow" />
        <h2 id="h-mobile" className="title">{t('mob.title')}</h2>
        <p className="lede">{t('mob.sub')}</p>
        <PhoneSteps />
        <Act a={{ k: 'cta.trial', href: LINKS.trial }} b={{ k: 'cta.demo', href: LINKS.demo }} />
      </Panel>

      <Panel id="core" product>
        <Eyebrow k="core.eyebrow" />
        <h2 id="h-core" className="title">{t('core.title')}</h2>
        <p className="lede">{t('core.sub')}</p>
        <ServiceTiles />
        <Act a={{ k: 'cta.trial', href: LINKS.trial }} b={{ k: 'cta.demo', href: LINKS.demo }} />
      </Panel>

      <Panel id="money" product>
        <Eyebrow k="money.eyebrow" />
        <h2 id="h-money" className="title">{t('money.title')}</h2>
        <p className="lede">{t('money.sub')}</p>
        <PainFix id="money" />
        <ProductShowcase id="money" />
        <div className="payline">
          <PayLogos ch={['money']} />
          <span className="zchip" title={t('money.zatca')}>
            <Logo k="zatca" ch={['money']} />
          </span>
          <span>{t('money.pay')}</span>
        </div>
        <StillCard kind="invoice" />
        <Act a={{ k: 'cta.receive', href: LINKS.trial }} b={{ k: 'cta.whatsapp', href: LINKS.whatsapp }} />
      </Panel>

      <Panel id="services" product aside={<PhoneMoment chapter="services" />}>
        <Eyebrow k="services.eyebrow" />
        <h2 id="h-services" className="title">{t('services.title')}</h2>
        <p className="lede">{t('services.sub')}</p>
        <PainFix id="services" />
        <PhoneSteps chapter="services" />
        <StillCard kind="task" />
        <Act a={{ k: 'cta.market', href: LINKS.marketplace }} b={{ k: 'cta.vendor', href: LINKS.vendor }} />
      </Panel>

      <Panel id="network" product>
        <Eyebrow k="network.eyebrow" />
        <h2 id="h-network" className="title">{t('network.title')}</h2>
        <PainFix id="network" />
        <Integrations />
        <Act a={{ k: 'cta.operator', href: LINKS.operator }} b={{ k: 'cta.joinOp', href: LINKS.trial }} />
      </Panel>

      <Panel id="champions" product>
        <Eyebrow k="champ.eyebrow" />
        <h2 id="h-champions" className="title">{t('champ.title')}</h2>
        <p className="lede">{t('champ.body')}</p>
        <ChampionSteps />
        <Act a={{ k: 'cta.champion', href: LINKS.champions }} b={{ k: 'cta.trial', href: LINKS.trial }} />
      </Panel>

      <Panel id="analytics" product>
        <Eyebrow k="analytics.eyebrow" />
        <h2 id="h-analytics" className="title">{t('analytics.title')}</h2>
        <p className="lede">{t('analytics.sub')}</p>
        <PainFix id="analytics" />
        <ProductShowcase id="analytics" />
        <Act a={{ k: 'cta.trial', href: LINKS.trial }} b={{ k: 'cta.demo', href: LINKS.demo }} />
      </Panel>

      <Panel id="faq" wide>
        <Eyebrow k="faq.eyebrow" />
        <h2 id="h-faq" className="title title--sm">{t('faq.title')}</h2>
        <Faq />
        <Act a={{ k: 'cta.whatsapp', href: LINKS.whatsapp }} b={{ k: 'cta.email', href: LINKS.email }} />
        <Partners />
      </Panel>

      <Panel id="final">
        <h2 id="h-final" className="display display--final">
          <span>{t('final.title1')}</span>
          <span>{t('final.title2')}</span>
        </h2>
        <p className="lede">{t('final.sub')}</p>
        <ol className="chain">
          {t('final.chain')
            .split(',')
            .map((c) => (
              <li key={c}>{c}</li>
            ))}
        </ol>
        <CTA secondaryKey="cta.contact" secondaryHref={LINKS.email} />
        <footer className="foot">
          <a href={LINKS.email}>info@rushd.tech</a>
          <span aria-hidden="true">·</span>
          <a href={LINKS.whatsapp} target="_blank" rel="noreferrer">
            {t('footer.whatsapp')}
          </a>
          <span aria-hidden="true">·</span>
          <span>{t('footer.rights')}</span>
        </footer>
      </Panel>

      <JourneyTimeline />
    </div>
  )
}
