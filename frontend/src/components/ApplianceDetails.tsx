import { ExternalLink } from 'lucide-react'
import { useApp } from '../context/AppContext'
import type { Alternatives, Appliance } from '../services/types'
import { day, n0, n1, pkr } from '../utils/format'

const LONG_PAYBACK_MONTHS = 60
const MAX_SHOWN_MONTHS = 120

/** Everything known about one appliance, and real lower-power products that do the same job. */
export function ApplianceDetails({ item, swap, checkedOn }: { item: Appliance; swap?: Alternatives['items'][number]; checkedOn?: string }) {
  const { t } = useApp()
  const facts = [
    [t.swap.power, `${n0(item.wattage)} W`],
    [t.swap.voltage, t.swap.supply],
    [t.swap.quantity, String(item.quantity)],
    [t.swap.units, n1(item.monthly_kwh)],
    ...(item.monthly_cost !== null ? [[t.swap.cost, pkr(item.monthly_cost)]] : []),
  ]
  return (
    <details data-tour="details" className="col-span-full mt-2">
      <summary className="text-brand-ink min-h-9 cursor-pointer py-1.5 text-sm font-semibold">{t.swap.details}</summary>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-5">
        {facts.map(([label, value]) => (
          <div key={label}><dt className="text-muted">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>
        ))}
      </dl>
      {swap && (
        <div className="mt-4">
          <h3 className="text-sm font-semibold">{t.swap.title}</h3>
          {swap.reason && <p className="text-muted mt-1 text-sm">{t.swap.reason[swap.reason]}</p>}
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {swap.products.map((product) => (
              <article key={product.url} className="border-line rounded-xl border p-4 text-sm">
                <h4 className="font-semibold">{product.name}</h4>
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
                <p className="text-muted mt-3">{product.note} {product.in_stock ? t.swap.inStock : t.swap.askStock}.</p>
                {product.payback_months !== null && product.payback_months > LONG_PAYBACK_MONTHS && <p className="mt-2">{t.swap.longPayback}</p>}
                <a className="text-brand-ink mt-2 inline-flex min-h-9 items-center gap-1.5 font-semibold underline" href={product.url} target="_blank" rel="noreferrer">
                  {t.swap.buy(product.shop)} <ExternalLink size={14} aria-hidden />
                </a>
              </article>
            ))}
          </div>
          {swap.products.length > 0 && checkedOn && <p className="text-muted mt-2 text-xs leading-relaxed">{t.swap.checked(day(checkedOn))}</p>}
        </div>
      )}
    </details>
  )
}
