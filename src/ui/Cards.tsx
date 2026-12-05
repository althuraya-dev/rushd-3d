import type { ChapterId } from '../core/chapters'
import { state } from '../core/store'
import { BRAND, BRAND_NAME, useNear, type BrandKey } from './lazy'

export type CardKind = 'booking' | 'code' | 'task' | 'invoice'

const ar = () => state.lang === 'ar'
const L = (a: string, e: string) => (ar() ? a : e)

/** A brand logo that only loads once its chapter is near */
export function Logo({ k, ch, className = '' }: { k: BrandKey; ch: ChapterId[]; className?: string }) {
  const near = useNear(ch, 1)
  return <img className={`logo logo--${k} ${className}`} src={near ? BRAND[k] : undefined} alt={BRAND_NAME[k]} decoding="async" />
}

function Check() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <path d="M3 8.5l3.2 3L13 4.5" />
    </svg>
  )
}

/** deterministic QR-like matrix for the invoice (decorative) */
function Qr() {
  const n = 21
  const cells: [number, number][] = []
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const finder = (i < 7 && j < 7) || (i > 13 && j < 7) || (i < 7 && j > 13)
      const on = finder
        ? (i % 14 === 0 || i % 14 === 6 || j % 14 === 0 || j % 14 === 6 || (i % 14 > 1 && i % 14 < 5 && j % 14 > 1 && j % 14 < 5)) && !(i % 14 === 6 && j > 6 && j < 14) && !(j % 14 === 6 && i > 6 && i < 14)
        : ((Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1 + 1) % 1 > 0.52
      if (on) cells.push([i, j])
    }
  return (
    <svg className="card__qr" viewBox={`0 0 ${n} ${n}`} aria-hidden="true" shapeRendering="crispEdges">
      {cells.map(([i, j]) => (
        <rect key={i * n + j} x={i} y={j} width="1" height="1" />
      ))}
    </svg>
  )
}

export function Card({ kind }: { kind: CardKind }) {
  if (kind === 'booking')
    return (
      <div className="card card--booking">
        <div className="card__head">
          <Logo k="airbnb" ch={['channels']} />
          <span className="card__pill card__pill--ok">{L('مؤكد', 'Confirmed')}</span>
        </div>
        <p className="card__title">{L('حجز جديد · وحدة ١٢', 'New booking · Unit 12')}</p>
        <dl className="card__rows">
          <div>
            <dt>{L('الضيف', 'Guest')}</dt>
            <dd>{L('نورة س.', 'Noura S.')}</dd>
          </div>
          <div>
            <dt>{L('الإقامة', 'Stay')}</dt>
            <dd>{L('١٢ – ١٥ نوفمبر · ٣ ليالٍ', 'Nov 12 – 15 · 3 nights')}</dd>
          </div>
          <div>
            <dt>{L('المبلغ', 'Total')}</dt>
            <dd className="num">{L('١٬٩٢٠ ر.س', 'SAR 1,920')}</dd>
          </div>
        </dl>
        <p className="card__foot">
          <Check /> {L('التقويم محدّث على كل القنوات', 'Calendar updated on every channel')}
        </p>
      </div>
    )
  if (kind === 'code')
    return (
      <div className="card card--code">
        <div className="card__head">
          <span className="card__label">{L('رمز الدخول · وحدة ١٢', 'Entry code · Unit 12')}</span>
          <span className="card__brand">TTLock</span>
        </div>
        <p className="card__code" dir="ltr">
          {'4826'.split('').map((d, i) => (
            <span key={i}>{d}</span>
          ))}
        </p>
        <p className="card__meta">{L('صالح من ١٢ نوفمبر ٣:٠٠ م حتى المغادرة ١٥ نوفمبر ١٢:٠٠ م', 'Valid Nov 12, 3:00 PM until checkout Nov 15, 12:00 PM')}</p>
        <p className="card__foot">
          <Check /> {L('أُرسل مع رسالة الترحيب', 'Sent with the welcome message')}
        </p>
      </div>
    )
  if (kind === 'task')
    return (
      <div className="card card--task">
        <div className="card__head">
          <span className="card__label">{L('تنظيف · وحدة ١٢', 'Cleaning · Unit 12')}</span>
          <span className="card__pill card__pill--ok">{L('مكتملة', 'Done')}</span>
        </div>
        <TaskPhotos />
        <p className="card__meta">{L('مورد نظافة موثّق · ٤٢ دقيقة · ٣ صور', 'Verified cleaning vendor · 42 min · 3 photos')}</p>
        <div className="card__actions">
          <span className="card__btn">{L('موافقة ودفع', 'Approve & pay')}</span>
          <span className="card__muted">{L('الدفع بعد موافقتك', 'Paid on your approval')}</span>
        </div>
      </div>
    )
  return (
    <div className="card card--invoice">
      <div className="card__head">
        <span className="card__label">{L('فاتورة ضريبية مبسطة', 'Simplified tax invoice')}</span>
        <span className="card__pill card__pill--ok">
          <Check /> {L('مختومة', 'Sealed')}
        </span>
      </div>
      <dl className="card__rows">
        <div>
          <dt>{L('٣ ليالٍ · وحدة ١٢', '3 nights · Unit 12')}</dt>
          <dd className="num">{L('١٬٦٧٠٫٠٠', '1,670.00')}</dd>
        </div>
        <div>
          <dt>{L('ضريبة القيمة المضافة ١٥٪', 'VAT 15%')}</dt>
          <dd className="num">{L('٢٥٠٫٥٠', '250.50')}</dd>
        </div>
        <div className="total">
          <dt>{L('الإجمالي', 'Total')}</dt>
          <dd className="num">{L('١٬٩٢٠٫٥٠ ر.س', 'SAR 1,920.50')}</dd>
        </div>
      </dl>
      <div className="card__payrow">
        <Qr />
        <div>
          <p className="card__meta">{L('دُفعت عبر رشد باي', 'Paid via Rushd Pay')}</p>
          <PayLogos ch={['money']} />
        </div>
      </div>
      <div className="card__zatca">
        <span>{L('متوافقة مع', 'Compliant with')}</span>
        <Logo k="zatca" ch={['money']} />
      </div>
    </div>
  )
}

function TaskPhotos() {
  const near = useNear(['unit', 'services'], 1)
  return (
    <div className="card__photos">
      {['bed', 'living', 'kitchen'].map((p) => (
        <img key={p} src={near ? `/cards/proof-${p}.jpg` : undefined} alt="" decoding="async" />
      ))}
    </div>
  )
}

export function PayLogos({ ch }: { ch: ChapterId[] }) {
  return (
    <span className="paylogos">
      <Logo k="mada" ch={ch} />
      <Logo k="visa" ch={ch} />
      <Logo k="applepay" ch={ch} />
    </span>
  )
}
