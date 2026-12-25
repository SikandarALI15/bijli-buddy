import { ExternalLink, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { useApp } from '../context/AppContext'
import { useApi } from '../hooks/useApi'
import type { Alternative, Alternatives, Appliance } from '../services/types'
import { day, n0, n1, pkr } from '../utils/format'
import { Badge } from './ui'

const LONG_PAYBACK_MONTHS = 60
const MAX_SHOWN_MONTHS = 120

/** Everything known about one appliance, and real lower-power products that do the same job. */
export function ApplianceDetails({ item }: { item: Appliance }) {
  const { t } = useApp()
  const [open, setOpen] = useState(false)
  const facts = [
    [t.swap.power, `${n0(item.wattage)} W`],
    [t.swap.voltage, t.swap.supply],
    [t.swap.quantity, String(item.quantity)],
    [t.swap.units, n1(item.monthly_kwh)],
    ...(item.monthly_cost !== null ? [[t.swap.cost, pkr(item.monthly_cost)]] : []),
  ]
  return (
    <details data-tour="details" onToggle={(event) => setOpen(event.currentTarget.open)} className="col-span-full mt-2">
      <summary className="text-brand-ink min-h-9 cursor-pointer py-1.5 text-sm font-semibold">{t.swap.details}</summary>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-5">
        {facts.map(([label, value]) => (
          <div key={label}><dt className="text-muted">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>
        ))}
      </dl>
      {open && <LowerPower key={[item.wattage, item.quantity, item.hours_per_day, item.days_per_month, item.category, item.name].join()} item={item} />}
    </details>
  )
}

/** Asks the shops when the details are opened, so nothing is fetched for appliances nobody looks at. */
function LowerPower({ item }: { item: Appliance }) {
  const { t } = useApp()
  const { data, failed, reload } = useApi<Alternatives>(`/appliances/${item.id}/alternatives`)
  const time = data?.checked_at && new Date(data.checked_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  return (
    <div className="mt-4" aria-live="polite" aria-busy={!data && !failed}>
      <h3 className="text-sm font-semibold">{t.swap.title}</h3>
      {!data && !failed && <p className="text-muted mt-2 flex items-center gap-2 text-sm"><LoaderCircle size={16} className="animate-spin" aria-hidden /> {t.swap.searching}</p>}
      {!data && failed && <p className="text-muted mt-2 text-sm">{t.swap.failed} <button type="button" className="text-brand-ink min-h-9 font-semibold underline" onClick={() => void reload()}>{t.common.retry}</button></p>}
      {data?.reason && <p className="text-muted mt-1 text-sm">{t.swap.reason[data.reason]}</p>}
      {data && data.products.length > 0 && (
        <>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">{data.products.map((product) => <Product key={product.url} item={item} product={product} />)}</div>
          <p className="text-muted mt-2 text-xs leading-relaxed">
            {data.products.some((product) => product.live) && time && `${t.swap.checkedNow(time)} `}
            {data.products.some((product) => !product.live) && `${t.swap.checked(day(data.checked_on))} `}
            {t.swap.terms}
          </p>
        </>
      )}
    </div>
  )
}

function Product({ item, product }: { item: Appliance; product: Alternative }) {
  const { t } = useApp()
  return (
    <article className="border-line rounded-xl border p-4 text-sm">
      <div className="flex items-start justify-between gap-2">
        <h4 className="font-semibold">{product.name}</h4>
        {product.live && <Badge tone="good">{t.swap.live}</Badge>}
      </div>
      <p className="text-muted">{t.swap.watts(n0(item.wattage), n0(product.watts))}</p>
      <dl className="mt-3 space-y-1.5">
        <div className="flex justify-between gap-3">
          <dt className="text-muted">{t.swap.price}</dt>
          <dd className="text-right font-semibold tabular-nums">{pkr(product.price_pkr)}{item.quantity > 1 && <span className="text-muted block font-normal">{t.swap.total(item.quantity, pkr(product.total_price))}</span>}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted">{t.swap.saves}</dt>
          <dd className="text-right font-semibold tabular-nums">{n1(product.kwh_saved)} {t.common.units}{product.pkr_saved !== null ? `, ${pkr(product.pkr_saved)}` : <span className="text-muted block font-normal">{t.swap.noPrice}</span>}</dd>
        </div>
        {product.payback_months !== null && (
          <div className="flex justify-between gap-3">
            <dt className="text-muted">{t.swap.payback}</dt>
            <dd className="text-right font-semibold tabular-nums">{product.payback_months > MAX_SHOWN_MONTHS ? t.swap.overTen : product.payback_months < 24 ? t.swap.months(product.payback_months) : t.swap.years(n1(product.payback_months / 12))}</dd>
          </div>
        )}
      </dl>
      <p className="text-muted mt-3">{product.note} {product.live ? t.swap.inStockNow : product.in_stock ? t.swap.inStock : t.swap.askStock}.</p>
      {product.payback_months !== null && product.payback_months > LONG_PAYBACK_MONTHS && <p className="mt-2">{t.swap.longPayback}</p>}
      <a className="text-brand-ink mt-2 inline-flex min-h-9 items-center gap-1.5 font-semibold underline" href={product.url} target="_blank" rel="noreferrer">
        {t.swap.buy(product.shop)} <ExternalLink size={14} aria-hidden />
      </a>
    </article>
  )
}
